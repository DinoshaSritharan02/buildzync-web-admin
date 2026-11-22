import { InjectionToken } from '@angular/core';
import { Observable } from 'rxjs';
import {
  AdminAnnouncementItem,
  AdminDeliveryRecord,
  AdminNotificationItem,
  CreateAnnouncementDraft,
  NotificationsSnapshot,
} from './notifications.models';

export interface NotificationsRepository {
  getNotificationsSnapshot(): Observable<NotificationsSnapshot>;
  markNotificationRead(notificationId: string): Observable<AdminNotificationItem>;
  markAllNotificationsRead(): Observable<{ updatedCount: number }>;
  createOrPublishAnnouncement(
    draft: CreateAnnouncementDraft,
    idempotencyKey: string,
    actorName: string,
  ): Observable<AdminAnnouncementItem>;
  retryDelivery(deliveryId: string, idempotencyKey: string): Observable<AdminDeliveryRecord>;
}

export const NOTIFICATIONS_REPOSITORY = new InjectionToken<NotificationsRepository>(
  'NOTIFICATIONS_REPOSITORY',
);
