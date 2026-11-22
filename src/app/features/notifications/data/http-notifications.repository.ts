import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, catchError, forkJoin, map, of, switchMap, throwError } from 'rxjs';
import { ADMIN_API_ENDPOINTS } from '../../../core/config/api-endpoints';
import {
  AdminAnnouncementItem,
  AdminDeliveryRecord,
  AdminNotificationItem,
  CreateAnnouncementDraft,
  NotificationsSnapshot,
} from '../domain/notifications.models';
import { NotificationsRepository } from '../domain/notifications.repository';

interface ApiAnnouncementsResponse {
  items?: readonly AdminAnnouncementItem[];
  announcements?: readonly AdminAnnouncementItem[];
  notifications?: readonly AdminNotificationItem[];
}

interface ApiDeliveryResponse {
  items?: readonly AdminDeliveryRecord[];
}

/**
 * Production HTTP Notifications & Announcements repository wired strictly to registered API v2.4 routes.
 * Pending server capabilities (GAP-ADM-07 delivery retry) fail closed rather than calling unapproved endpoints.
 */
@Injectable()
export class HttpNotificationsRepository implements NotificationsRepository {
  private readonly http = inject(HttpClient);

  getNotificationsSnapshot(): Observable<NotificationsSnapshot> {
    return this.http.get<ApiAnnouncementsResponse>(ADMIN_API_ENDPOINTS.governance.announcements).pipe(
      switchMap((res) => {
        const announcements = res?.items ?? res?.announcements ?? [];
        const notifications = res?.notifications ?? [];
        const deliveryObservables = announcements
          .slice(0, 5)
          .map((a) =>
            this.http
              .get<ApiDeliveryResponse>(ADMIN_API_ENDPOINTS.governance.announcementDelivery(a.id))
              .pipe(
                map((dRes) => dRes?.items ?? []),
                catchError(() => of([] as readonly AdminDeliveryRecord[])),
              ),
          );
        if (deliveryObservables.length === 0) {
          return of({ notifications, announcements, deliveries: [] });
        }
        return forkJoin(deliveryObservables).pipe(
          map((groups) => ({
            notifications,
            announcements,
            deliveries: groups.flat(),
          })),
        );
      }),
    );
  }

  markNotificationRead(notificationId: string): Observable<AdminNotificationItem> {
    return throwError(() => ({
      status: 501,
      error: {
        code: 'ADMIN_INBOX_ENDPOINT_PENDING',
        detail: `No API v2.4 endpoint is registered yet to mark inbox notification ${notificationId} read.`,
      },
    }));
  }

  markAllNotificationsRead(): Observable<{ updatedCount: number }> {
    return throwError(() => ({
      status: 501,
      error: {
        code: 'ADMIN_INBOX_ENDPOINT_PENDING',
        detail: 'No API v2.4 endpoint is registered yet for bulk Admin inbox read acknowledgement.',
      },
    }));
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

  retryDelivery(deliveryId: string): Observable<AdminDeliveryRecord> {
    return throwError(() => ({
      status: 501,
      error: {
        code: 'GAP_ADM_07_RETRY_PENDING',
        detail: `Production delivery retry for ${deliveryId} is pending backend endpoint contract GAP-ADM-07.`,
      },
    }));
  }
}
