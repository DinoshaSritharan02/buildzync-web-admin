import { Injectable, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { AdminSessionService } from '../../../core/services/admin-session.service';
import {
  AdminAnnouncementItem,
  AdminDeliveryRecord,
  AdminNotificationItem,
  AnnouncementAudience,
  canRetryDelivery,
  CreateAnnouncementDraft,
  isSafeInternalAdminRoute,
  NotificationCategory,
  PERMITTED_ANNOUNCEMENT_AUDIENCES,
  validateAnnouncementDraft,
} from '../domain/notifications.models';
import { NOTIFICATIONS_REPOSITORY } from '../domain/notifications.repository';

export type NotificationsTab = 'inbox' | 'announcements' | 'delivery';
export type InboxReadFilter = 'all' | 'unread' | 'read';

@Injectable()
export class NotificationsStore {
  private readonly repo = inject(NOTIFICATIONS_REPOSITORY);
  private readonly sessionService = inject(AdminSessionService);
  private readonly router = inject(Router);

  readonly loading = signal(false);
  readonly error = signal('');
  readonly actionMessage = signal('');
  readonly actionError = signal('');

  readonly notifications = signal<readonly AdminNotificationItem[]>([]);
  readonly announcements = signal<readonly AdminAnnouncementItem[]>([]);
  readonly deliveries = signal<readonly AdminDeliveryRecord[]>([]);

  readonly activeTab = signal<NotificationsTab>('inbox');
  readonly composeMode = signal(false);
  readonly selectedNotificationId = signal<string | null>(null);

  // Inbox Filters
  readonly inboxSearch = signal('');
  readonly inboxReadFilter = signal<InboxReadFilter>('all');
  readonly inboxCategoryFilter = signal<'all' | NotificationCategory>('all');
  readonly inboxFilterOpen = signal(false);

  // Announcement Composer Form State (F-ADM-08)
  readonly annTitle = signal('');
  readonly annAudience = signal<AnnouncementAudience>('All Users');
  readonly annBody = signal('');
  readonly annSchedule = signal('');
  readonly annPublishImmediate = signal(true);
  readonly formDirty = signal(false);
  readonly submittingAnnouncement = signal(false);
  readonly publishConfirmOpen = signal(false);

  // Unsaved-changes guard modal state for tab/composer transitions & route deactivation
  readonly unsavedModalOpen = signal(false);
  private pendingTabSwitch: NotificationsTab | null = null;
  private pendingCloseComposer = false;
  private pendingDeactivateResolve: ((allow: boolean) => void) | null = null;

  // Delivery Retry confirmation & lock state (ADM-UC-023)
  readonly pendingRetryRecord = signal<AdminDeliveryRecord | null>(null);
  readonly retryingDeliveryId = signal<string | null>(null);

  readonly audiences = PERMITTED_ANNOUNCEMENT_AUDIENCES;

  readonly unreadCount = computed(
    () => this.notifications().filter((n) => !n.isRead).length,
  );

  readonly announcementCounts = computed(() => {
    const list = this.announcements();
    return {
      published: list.filter((a) => a.status === 'Published').length,
      scheduledOrDraft: list.filter((a) => a.status !== 'Published').length,
      total: list.length,
    };
  });

  readonly deliveryCounts = computed(() => {
    const list = this.deliveries();
    return {
      total: list.length,
      delivered: list.filter((d) => d.deliveryState === 'Delivered' || d.deliveryState === 'Dispatched').length,
      queued: list.filter((d) => d.deliveryState === 'Queued').length,
      failed: list.filter((d) => d.deliveryState === 'Failed').length,
    };
  });

  readonly activeInboxFilterCount = computed(() => {
    let count = 0;
    if (this.inboxReadFilter() !== 'all') count++;
    if (this.inboxCategoryFilter() !== 'all') count++;
    return count;
  });

  readonly filteredNotifications = computed(() => {
    const q = this.inboxSearch().trim().toLowerCase();
    const readFilter = this.inboxReadFilter();
    const categoryFilter = this.inboxCategoryFilter();
    return this.notifications().filter((n) => {
      if (readFilter === 'unread' && n.isRead) return false;
      if (readFilter === 'read' && !n.isRead) return false;
      if (categoryFilter !== 'all' && n.category !== categoryFilter) return false;
      if (!q) return true;
      return (
        n.title.toLowerCase().includes(q) ||
        n.message.toLowerCase().includes(q) ||
        n.id.toLowerCase().includes(q) ||
        n.sourceLabel.toLowerCase().includes(q)
      );
    });
  });

  readonly selectedNotification = computed(() => {
    const id = this.selectedNotificationId();
    if (!id) return null;
    return this.notifications().find((n) => n.id === id) ?? null;
  });

  load(silent = false): void {
    if (!silent) {
      this.loading.set(true);
      this.error.set('');
    }
    this.repo.getNotificationsSnapshot().subscribe({
      next: (snapshot) => {
        if (!silent || JSON.stringify(this.notifications()) !== JSON.stringify(snapshot.notifications)) {
          this.notifications.set(snapshot.notifications);
        }
        if (!silent || JSON.stringify(this.announcements()) !== JSON.stringify(snapshot.announcements)) {
          this.announcements.set(snapshot.announcements);
        }
        if (!silent || JSON.stringify(this.deliveries()) !== JSON.stringify(snapshot.deliveries)) {
          this.deliveries.set(snapshot.deliveries);
        }
        if (!silent) {
          this.loading.set(false);
        }
      },
      error: (err) => {
        if (!silent) {
          this.error.set(
            err?.problem?.detail ||
              err?.error?.detail ||
              err?.message ||
              'Failed to load communications & delivery data.',
          );
          this.loading.set(false);
        }
      },
    });
  }

  clearMessages(): void {
    this.actionMessage.set('');
    this.actionError.set('');
  }

  clearInboxFilters(): void {
    this.inboxReadFilter.set('all');
    this.inboxCategoryFilter.set('all');
  }

  selectNotification(item: AdminNotificationItem): void {
    this.clearMessages();
    this.selectedNotificationId.set(item.id);
    if (!item.isRead) {
      this.markNotificationRead(item.id);
    }
  }

  markNotificationRead(notificationId: string): void {
    this.repo.markNotificationRead(notificationId).subscribe({
      next: (updated) => {
        this.notifications.update((list) =>
          list.map((item) => (item.id === updated.id ? updated : item)),
        );
      },
      error: (err) => {
        this.actionError.set(
          (err?.problem?.detail || err?.error?.detail || err?.message) || 'Failed to persist notification read status.',
        );
      },
    });
  }

  markAllRead(): void {
    this.clearMessages();
    this.repo.markAllNotificationsRead().subscribe({
      next: (res) => {
        this.notifications.update((list) => list.map((item) => ({ ...item, isRead: true })));
        this.actionMessage.set(`Marked ${res.updatedCount} notification(s) as read.`);
      },
      error: (err) => {
        this.actionError.set(
          (err?.problem?.detail || err?.error?.detail || err?.message) || 'Failed to mark all notifications as read.',
        );
      },
    });
  }

  navigateToNotificationSource(item: AdminNotificationItem): void {
    this.clearMessages();
    if (!this.sessionService.hasPrivilegedAccess()) {
      this.actionError.set('Active MFA-verified PlatformAdmin session required for navigation.');
      return;
    }
    if (!isSafeInternalAdminRoute(item.targetRoute)) {
      this.actionError.set(
        `Blocked unsafe deep-link target "${item.targetRoute}". Only allowlisted internal Admin routes are permitted.`,
      );
      return;
    }
    void this.router.navigateByUrl(item.targetRoute);
  }

  requestTabSwitch(target: NotificationsTab): void {
    if (this.activeTab() === target) return;
    if (this.composeMode() && this.formDirty()) {
      this.pendingTabSwitch = target;
      this.pendingCloseComposer = false;
      this.unsavedModalOpen.set(true);
      return;
    }
    this.composeMode.set(false);
    this.selectedNotificationId.set(null);
    this.activeTab.set(target);
  }

  toggleComposer(open: boolean): void {
    if (!open && this.formDirty()) {
      this.pendingCloseComposer = true;
      this.pendingTabSwitch = null;
      this.unsavedModalOpen.set(true);
      return;
    }
    this.clearMessages();
    this.composeMode.set(open);
    if (!open) {
      this.resetComposerFields();
    }
  }

  updateComposerField(field: 'title' | 'audience' | 'body' | 'schedule' | 'immediate', value: string | boolean): void {
    this.formDirty.set(true);
    if (field === 'title' && typeof value === 'string') this.annTitle.set(value);
    if (field === 'audience' && typeof value === 'string') this.annAudience.set(value as AnnouncementAudience);
    if (field === 'body' && typeof value === 'string') this.annBody.set(value);
    if (field === 'schedule' && typeof value === 'string') this.annSchedule.set(value);
    if (field === 'immediate' && typeof value === 'boolean') this.annPublishImmediate.set(value);
  }

  requestAnnouncementPublish(): void {
    this.clearMessages();
    const draft = this.buildDraft();
    const check = validateAnnouncementDraft(draft);
    if (!check.valid) {
      this.actionError.set(check.error ?? 'Invalid announcement details.');
      return;
    }
    this.publishConfirmOpen.set(true);
  }

  cancelAnnouncementPublish(): void {
    this.publishConfirmOpen.set(false);
  }

  confirmAnnouncementPublish(): void {
    if (this.submittingAnnouncement()) {
      return;
    }
    this.clearMessages();
    const draft = this.buildDraft();
    const check = validateAnnouncementDraft(draft);
    if (!check.valid) {
      this.publishConfirmOpen.set(false);
      this.actionError.set(check.error ?? 'Invalid announcement details.');
      return;
    }

    const actorName = this.sessionService.session()?.fullName || 'Platform Admin';
    const idempotencyKey = `ann-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

    this.submittingAnnouncement.set(true);
    this.repo.createOrPublishAnnouncement(draft, idempotencyKey, actorName).subscribe({
      next: (created) => {
        this.announcements.update((list) => [created, ...list]);
        this.submittingAnnouncement.set(false);
        this.publishConfirmOpen.set(false);
        this.composeMode.set(false);
        this.resetComposerFields();
        this.actionMessage.set(
          created.status === 'Published'
            ? `Announcement ${created.id.toUpperCase()} published to ${created.targetAudience}.`
            : `Announcement ${created.id.toUpperCase()} scheduled cleanly.`,
        );
      },
      error: (err) => {
        this.submittingAnnouncement.set(false);
        this.publishConfirmOpen.set(false);
        this.actionError.set(
          (err?.problem?.detail || err?.error?.detail || err?.message) || 'Announcement submission failed; draft content was preserved.',
        );
      },
    });
  }

  canRetry(record: AdminDeliveryRecord): boolean {
    return canRetryDelivery(record);
  }

  requestDeliveryRetry(record: AdminDeliveryRecord): void {
    this.clearMessages();
    if (!canRetryDelivery(record)) {
      this.actionError.set('Only Failed deliveries within retry attempt limits can be retried.');
      return;
    }
    this.pendingRetryRecord.set(record);
  }

  cancelDeliveryRetry(): void {
    this.pendingRetryRecord.set(null);
  }

  confirmDeliveryRetry(): void {
    const target = this.pendingRetryRecord();
    if (!target || this.retryingDeliveryId() === target.id) {
      return;
    }
    const idempotencyKey = `retry-${target.id}-${target.attemptCount}-${Date.now()}`;
    this.retryingDeliveryId.set(target.id);
    this.repo.retryDelivery(target.id, idempotencyKey).subscribe({
      next: (updated) => {
        this.deliveries.update((list) =>
          list.map((d) => (d.id === updated.id ? updated : d)),
        );
        this.retryingDeliveryId.set(null);
        this.pendingRetryRecord.set(null);
        this.actionMessage.set(
          `Delivery ${updated.id.toUpperCase()} queued for transport retry (Attempt #${updated.attemptCount}).`,
        );
      },
      error: (err) => {
        this.retryingDeliveryId.set(null);
        this.pendingRetryRecord.set(null);
        this.actionError.set((err?.problem?.detail || err?.error?.detail || err?.message) || 'Delivery retry failed.');
      },
    });
  }

  canDeactivate(): boolean | Promise<boolean> {
    if (!this.composeMode() || !this.formDirty()) {
      return true;
    }
    return new Promise<boolean>((resolve) => {
      this.pendingTabSwitch = null;
      this.pendingCloseComposer = false;
      this.pendingDeactivateResolve = resolve;
      this.unsavedModalOpen.set(true);
    });
  }

  stayOnEditor(): void {
    this.unsavedModalOpen.set(false);
    this.pendingTabSwitch = null;
    this.pendingCloseComposer = false;
    if (this.pendingDeactivateResolve) {
      const resolve = this.pendingDeactivateResolve;
      this.pendingDeactivateResolve = null;
      resolve(false);
    }
  }

  discardUnsavedChanges(): void {
    this.unsavedModalOpen.set(false);
    this.resetComposerFields();
    if (this.pendingDeactivateResolve) {
      const resolve = this.pendingDeactivateResolve;
      this.pendingDeactivateResolve = null;
      this.composeMode.set(false);
      resolve(true);
      return;
    }
    if (this.pendingCloseComposer) {
      this.pendingCloseComposer = false;
      this.composeMode.set(false);
    }
    if (this.pendingTabSwitch) {
      const target = this.pendingTabSwitch;
      this.pendingTabSwitch = null;
      this.composeMode.set(false);
      this.activeTab.set(target);
    }
  }

  private buildDraft(): CreateAnnouncementDraft {
    return {
      title: this.annTitle(),
      targetAudience: this.annAudience(),
      messageBody: this.annBody(),
      scheduledForUtc: this.annPublishImmediate() ? undefined : this.annSchedule(),
      publishImmediately: this.annPublishImmediate(),
    };
  }

  private resetComposerFields(): void {
    this.annTitle.set('');
    this.annAudience.set('All Users');
    this.annBody.set('');
    this.annSchedule.set('');
    this.annPublishImmediate.set(true);
    this.formDirty.set(false);
  }
}
