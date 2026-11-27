import { Inject, Injectable, isDevMode } from '@angular/core';
import { Observable, of, throwError } from 'rxjs';
import { ADMIN_ALLOW_MOCK_ADAPTERS } from './mock-admin-governance.adapter';
import {
  AdminAnnouncementItem,
  AdminDeliveryRecord,
  AdminNotificationItem,
  canRetryDelivery,
  CreateAnnouncementDraft,
  maskRecipientIdentifier,
  NotificationsSnapshot,
  validateAnnouncementDraft,
} from '../app/features/notifications/domain/notifications.models';
import { NotificationsRepository } from '../app/features/notifications/domain/notifications.repository';

const INITIAL_NOTIFICATIONS: readonly AdminNotificationItem[] = [
  {
    id: 'ntf-901',
    title: 'Verification case escalated for manual compliance review',
    message:
      'Kandy Apex Builders Ltd submitted CIDA Grade C3 renewal certificate awaiting Admin approval.',
    category: 'Verification',
    isRead: false,
    createdAtUtc: '2026-11-22T06:40:00Z',
    targetRoute: '/admin/verification',
    sourceLabel: 'VER-2026-101',
  },
  {
    id: 'ntf-902',
    title: 'Escrow milestone payout threshold notice',
    message:
      'Commercial escrow variance flag recorded on Galle Port Access upgrade (metadata alert only).',
    category: 'Finance',
    isRead: false,
    createdAtUtc: '2026-11-22T05:15:00Z',
    targetRoute: '/admin/projects',
    sourceLabel: 'PRJ-2026-002',
  },
  {
    id: 'ntf-903',
    title: 'Tender closing window reminder for Western Province batch',
    message:
      'Two verified contractors requested clarification via structured portal channel; tender window closes in 48h.',
    category: 'Tender',
    isRead: false,
    createdAtUtc: '2026-11-21T16:20:00Z',
    targetRoute: '/admin/projects',
    sourceLabel: 'PRJ-2026-001',
  },
  {
    id: 'ntf-904',
    title: 'Account restriction appeal submitted',
    message:
      'Deactivated Subcontractor account USR-CON-208 requested governance status review.',
    category: 'Governance',
    isRead: true,
    createdAtUtc: '2026-11-21T11:05:00Z',
    targetRoute: '/admin/users',
    sourceLabel: 'USR-CON-208',
  },
  {
    id: 'ntf-905',
    title: 'Daily audit ledger integrity checksum verified',
    message: 'Append-only audit chain check completed with zero anomalies detected.',
    category: 'System',
    isRead: true,
    createdAtUtc: '2026-11-21T02:00:00Z',
    targetRoute: '/admin/audit',
    sourceLabel: 'AUD-CHK-1121',
  },
];

const INITIAL_ANNOUNCEMENTS: readonly AdminAnnouncementItem[] = [
  {
    id: 'ann-2026-01',
    title: 'Mandatory CIDA Certificate Renewal Window (Q4 2026)',
    messageBody:
      'Verified contractors whose CIDA registration expires before 2026-12-31 must upload updated documentation via Business Verification.',
    targetAudience: 'Verified Contractors',
    status: 'Published',
    createdByAdmin: 'A. Perera (PlatformAdmin)',
    createdAtUtc: '2026-11-20T09:00:00Z',
    publishedAtUtc: '2026-11-20T09:00:00Z',
    recipientGroupCount: 142,
    version: 1,
  },
  {
    id: 'ann-2026-02',
    title: 'Planned Maintenance Window — Sunday 01:00–02:30 IST',
    messageBody:
      'BuildZync Portal will undergo database index maintenance. Read-only cached status pages remain online.',
    targetAudience: 'All Users',
    status: 'Scheduled',
    createdByAdmin: 'A. Perera (PlatformAdmin)',
    createdAtUtc: '2026-11-21T14:30:00Z',
    scheduledForUtc: '2026-11-29T19:30:00Z',
    recipientGroupCount: 386,
    version: 1,
  },
];

const INITIAL_DELIVERIES: readonly AdminDeliveryRecord[] = [
  {
    id: 'dlv-501',
    announcementId: 'ann-2026-01',
    sourceEventRef: 'ANN-2026-01',
    recipientDisplay: maskRecipientIdentifier('finance@kandybuilders.lk'),
    recipientRole: 'Contractor',
    title: 'Mandatory CIDA Certificate Renewal Window',
    channel: 'Email',
    deliveryState: 'Failed',
    attemptCount: 1,
    maxAttempts: 3,
    errorCode: 'SMTP_451_TEMP_GREYLST',
    lastAttemptAtUtc: '2026-11-22T06:10:00Z',
  },
  {
    id: 'dlv-502',
    announcementId: 'ann-2026-01',
    sourceEventRef: 'ANN-2026-01',
    recipientDisplay: maskRecipientIdentifier('+94771234518'),
    recipientRole: 'Contractor',
    title: 'Mandatory CIDA Certificate Renewal Window',
    channel: 'SMS',
    deliveryState: 'Delivered',
    attemptCount: 1,
    maxAttempts: 3,
    lastAttemptAtUtc: '2026-11-22T06:02:00Z',
  },
  {
    id: 'dlv-503',
    sourceEventRef: 'VER-2026-101',
    recipientDisplay: maskRecipientIdentifier('ops@colombostructures.lk'),
    recipientRole: 'Contractor',
    title: 'Verification Needs Information Notice',
    channel: 'Email',
    deliveryState: 'Queued',
    attemptCount: 1,
    maxAttempts: 3,
    lastAttemptAtUtc: '2026-11-22T06:41:00Z',
  },
  {
    id: 'dlv-504',
    sourceEventRef: 'ANN-2026-01',
    recipientDisplay: maskRecipientIdentifier('pm@southerninfra.lk'),
    recipientRole: 'Project Manager',
    title: 'Q4 Compliance Bulletin',
    channel: 'Email',
    deliveryState: 'Failed',
    attemptCount: 3,
    maxAttempts: 3,
    errorCode: 'PERMANENT_550_MAILBOX_FULL',
    lastAttemptAtUtc: '2026-11-21T18:00:00Z',
  },
];

@Injectable()
export class MockNotificationsRepository implements NotificationsRepository {
  private notifications: AdminNotificationItem[] = [...INITIAL_NOTIFICATIONS];
  private announcements: AdminAnnouncementItem[] = [...INITIAL_ANNOUNCEMENTS];
  private deliveries: AdminDeliveryRecord[] = [...INITIAL_DELIVERIES];
  private readonly seenAnnouncementKeys = new Map<string, AdminAnnouncementItem>();
  private readonly seenRetryKeys = new Map<string, AdminDeliveryRecord>();

  constructor(
    @Inject(ADMIN_ALLOW_MOCK_ADAPTERS) private readonly allowMocks: boolean,
  ) {}

  private assertMockAccess(): Observable<never> | null {
    if (!isDevMode() || !this.allowMocks) {
      return throwError(() => ({
        status: 403,
        error: {
          code: 'MOCK_GOVERNANCE_DISABLED',
          detail: 'Development mock notifications adapter cannot execute outside dev mode.',
        },
      }));
    }
    return null;
  }

  getNotificationsSnapshot(): Observable<NotificationsSnapshot> {
    const blocked = this.assertMockAccess();
    if (blocked) return blocked;
    return of({
      notifications: [...this.notifications],
      announcements: [...this.announcements],
      deliveries: [...this.deliveries],
    });
  }

  markNotificationRead(notificationId: string): Observable<AdminNotificationItem> {
    const blocked = this.assertMockAccess();
    if (blocked) return blocked;
    const idx = this.notifications.findIndex((n) => n.id === notificationId);
    if (idx === -1) {
      return throwError(() => ({
        status: 404,
        error: { code: 'NOTIFICATION_NOT_FOUND', detail: 'Notification item not found.' },
      }));
    }
    const updated: AdminNotificationItem = { ...this.notifications[idx], isRead: true };
    this.notifications = this.notifications.map((n, i) => (i === idx ? updated : n));
    return of(updated);
  }

  markAllNotificationsRead(): Observable<{ updatedCount: number }> {
    const blocked = this.assertMockAccess();
    if (blocked) return blocked;
    const unreadCount = this.notifications.filter((n) => !n.isRead).length;
    this.notifications = this.notifications.map((n) => ({ ...n, isRead: true }));
    return of({ updatedCount: unreadCount });
  }

  createOrPublishAnnouncement(
    draft: CreateAnnouncementDraft,
    idempotencyKey: string,
    actorName: string,
  ): Observable<AdminAnnouncementItem> {
    const blocked = this.assertMockAccess();
    if (blocked) return blocked;

    const existing = this.seenAnnouncementKeys.get(idempotencyKey);
    if (existing) {
      return throwError(() => ({
        status: 409,
        error: {
          code: 'DUPLICATE_ANNOUNCEMENT_SUBMISSION',
          detail: 'This announcement request was already submitted cleanly.',
        },
      }));
    }

    const validation = validateAnnouncementDraft(draft);
    if (!validation.valid) {
      return throwError(() => ({
        status: 422,
        error: { code: 'INVALID_ANNOUNCEMENT', detail: validation.error },
      }));
    }

    const nowIso = new Date().toISOString();
    const audienceCount =
      draft.targetAudience === 'All Users'
        ? 386
        : draft.targetAudience === 'Verified Contractors'
          ? 142
          : draft.targetAudience === 'Project Managers'
            ? 94
            : 150;

    const created: AdminAnnouncementItem = {
      id: `ann-2026-${String(this.announcements.length + 1).padStart(2, '0')}`,
      title: draft.title.trim(),
      messageBody: draft.messageBody.trim(),
      targetAudience: draft.targetAudience,
      status: draft.publishImmediately ? 'Published' : 'Scheduled',
      createdByAdmin: `${actorName} (PlatformAdmin)`,
      createdAtUtc: nowIso,
      scheduledForUtc: draft.publishImmediately ? undefined : draft.scheduledForUtc,
      publishedAtUtc: draft.publishImmediately ? nowIso : undefined,
      recipientGroupCount: audienceCount,
      version: 1,
    };

    this.seenAnnouncementKeys.set(idempotencyKey, created);
    this.announcements = [created, ...this.announcements];
    return of(created);
  }

  retryDelivery(deliveryId: string, idempotencyKey: string): Observable<AdminDeliveryRecord> {
    const blocked = this.assertMockAccess();
    if (blocked) return blocked;

    if (this.seenRetryKeys.has(idempotencyKey)) {
      return throwError(() => ({
        status: 409,
        error: {
          code: 'DUPLICATE_RETRY_REQUEST',
          detail: 'Delivery retry was already recorded for this request key.',
        },
      }));
    }

    const idx = this.deliveries.findIndex((d) => d.id === deliveryId);
    if (idx === -1) {
      return throwError(() => ({
        status: 404,
        error: { code: 'DELIVERY_NOT_FOUND', detail: 'Delivery record was not found.' },
      }));
    }

    const target = this.deliveries[idx];
    if (!canRetryDelivery(target)) {
      return throwError(() => ({
        status: 409,
        error: {
          code: 'DELIVERY_NOT_RETRYABLE',
          detail:
            target.deliveryState === 'Delivered'
              ? 'Delivered notifications cannot be retried.'
              : 'Delivery record is not in an eligible Failed state within retry limits.',
        },
      }));
    }

    const retried: AdminDeliveryRecord = {
      ...target,
      deliveryState: 'Queued',
      attemptCount: target.attemptCount + 1,
      errorCode: undefined,
      lastAttemptAtUtc: new Date().toISOString(),
    };
    this.seenRetryKeys.set(idempotencyKey, retried);
    this.deliveries = this.deliveries.map((d, i) => (i === idx ? retried : d));
    return of(retried);
  }
}
