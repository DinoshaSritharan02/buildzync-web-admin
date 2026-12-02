import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, catchError, forkJoin, map, of, switchMap } from 'rxjs';
import { ADMIN_API_ENDPOINTS } from '../../../core/config/api-endpoints';
import {
  AdminAnnouncementItem,
  AdminDeliveryRecord,
  AdminNotificationItem,
  CreateAnnouncementDraft,
  NotificationCategory,
  NotificationsSnapshot,
} from '../domain/notifications.models';
import { NotificationsRepository } from '../domain/notifications.repository';

function mapApiNotificationCategory(raw: string | undefined): NotificationCategory {
  switch ((raw ?? '').trim().toLowerCase()) {
    case 'finance':
      return 'Finance';
    case 'verification':
      return 'Verification';
    case 'tender':
      return 'Tender';
    case 'account':
    case 'security':
    case 'governance':
      return 'Governance';
    default:
      return 'System';
  }
}

function mapApiNotification(item: AdminNotificationItem): AdminNotificationItem {
  return {
    ...item,
    category: mapApiNotificationCategory(item.category),
  };
}

interface ApiAnnouncementsResponse {
  items?: readonly AdminAnnouncementItem[];
  announcements?: readonly AdminAnnouncementItem[];
  notifications?: readonly AdminNotificationItem[];
}

interface ApiDeliveryResponse {
  items?: readonly AdminDeliveryRecord[];
}

/**
 * Production HTTP Notifications & Announcements repository wired strictly to live BuildZync Admin routes.
 */
@Injectable()
export class HttpNotificationsRepository implements NotificationsRepository {
  private readonly http = inject(HttpClient);

  getNotificationsSnapshot(): Observable<NotificationsSnapshot> {
    return forkJoin({
      annRes: this.http.get<ApiAnnouncementsResponse | readonly AdminAnnouncementItem[]>(
        ADMIN_API_ENDPOINTS.governance.announcements,
        { params: { format: 'portal' } },
      ),
      notifRes: this.http
        .get<{ items?: readonly AdminNotificationItem[] } | readonly AdminNotificationItem[]>(
          ADMIN_API_ENDPOINTS.governance.notifications,
        )
        .pipe(catchError(() => of([] as readonly AdminNotificationItem[]))),
    }).pipe(
      switchMap(({ annRes, notifRes }) => {
        const announcements: readonly AdminAnnouncementItem[] = Array.isArray(annRes)
          ? annRes
          : ((annRes as ApiAnnouncementsResponse)?.items ??
              (annRes as ApiAnnouncementsResponse)?.announcements ??
              []);
        const notificationsFromAnn: readonly AdminNotificationItem[] = Array.isArray(annRes)
          ? []
          : ((annRes as ApiAnnouncementsResponse)?.notifications ?? []);
        const notificationsFromInbox: readonly AdminNotificationItem[] = Array.isArray(notifRes)
          ? notifRes
          : ((notifRes as { items?: readonly AdminNotificationItem[] })?.items ?? []);
        const notifications: readonly AdminNotificationItem[] = (
          notificationsFromInbox.length > 0 ? notificationsFromInbox : notificationsFromAnn
        ).map(mapApiNotification);

        const deliveryObservables: readonly Observable<readonly AdminDeliveryRecord[]>[] =
          announcements.slice(0, 5).map((a: AdminAnnouncementItem) =>
            this.http
              .get<ApiDeliveryResponse | readonly AdminDeliveryRecord[]>(
                ADMIN_API_ENDPOINTS.governance.announcementDelivery(a.id),
              )
              .pipe(
                map((dRes): readonly AdminDeliveryRecord[] =>
                  Array.isArray(dRes) ? dRes : ((dRes as ApiDeliveryResponse)?.items ?? []),
                ),
                catchError(() => of([] as readonly AdminDeliveryRecord[])),
              ),
          );
        if (deliveryObservables.length === 0) {
          return of({ notifications, announcements, deliveries: [] });
        }
        return forkJoin(deliveryObservables).pipe(
          map((groups: readonly (readonly AdminDeliveryRecord[])[]) => ({
            notifications,
            announcements,
            deliveries: groups.flat(),
          })),
        );
      }),
    );
  }

  markNotificationRead(notificationId: string): Observable<AdminNotificationItem> {
    return this.http
      .post<AdminNotificationItem>(
        ADMIN_API_ENDPOINTS.governance.markNotificationRead(notificationId),
        {},
      )
      .pipe(map(mapApiNotification));
  }

  markAllNotificationsRead(): Observable<{ updatedCount: number }> {
    return this.http.post<{ updatedCount: number }>(
      ADMIN_API_ENDPOINTS.governance.markAllNotificationsRead,
      {},
    );
  }

  createOrPublishAnnouncement(
    draft: CreateAnnouncementDraft,
    idempotencyKey: string,
    actorName: string,
  ): Observable<AdminAnnouncementItem> {
    return this.http
      .post<AdminAnnouncementItem>(
        ADMIN_API_ENDPOINTS.governance.announcements,
        {
          title: draft.title.trim(),
          targetAudience: draft.targetAudience,
          messageBody: draft.messageBody.trim(),
          scheduledForUtc: draft.publishImmediately ? undefined : draft.scheduledForUtc,
          createdByAdmin: actorName,
        },
        { headers: { 'Idempotency-Key': idempotencyKey } },
      )
      .pipe(
        switchMap((created) => {
          if (!draft.publishImmediately) {
            return of(created);
          }
          return this.http.post<AdminAnnouncementItem>(
            ADMIN_API_ENDPOINTS.governance.publishAnnouncement(created.id),
            {},
            { headers: { 'Idempotency-Key': `${idempotencyKey}:publish` } },
          );
        }),
      );
  }

  retryDelivery(deliveryId: string, idempotencyKey?: string): Observable<AdminDeliveryRecord> {
    const headers: Record<string, string> = {};
    if (idempotencyKey) {
      headers['Idempotency-Key'] = idempotencyKey;
    }
    return this.http.post<AdminDeliveryRecord>(
      ADMIN_API_ENDPOINTS.governance.retryAnnouncementDelivery(deliveryId),
      {},
      { headers },
    );
  }
}
