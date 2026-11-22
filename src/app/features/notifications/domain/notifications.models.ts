export type NotificationCategory = 'Finance' | 'Verification' | 'Tender' | 'Governance' | 'System';

export type AnnouncementAudience =
  | 'All Users'
  | 'Verified Contractors'
  | 'Project Managers'
  | 'Consultants & Suppliers';

export type AnnouncementStatus = 'Draft' | 'Scheduled' | 'Published';

export type DeliveryChannel = 'Email' | 'SMS' | 'InApp';

export type DeliveryOutcome = 'Queued' | 'Dispatched' | 'Delivered' | 'Failed';

export interface AdminNotificationItem {
  readonly id: string;
  readonly title: string;
  readonly message: string;
  readonly category: NotificationCategory;
  readonly isRead: boolean;
  readonly createdAtUtc: string;
  readonly targetRoute: string;
  readonly sourceLabel: string;
}

export interface AdminAnnouncementItem {
  readonly id: string;
  readonly title: string;
  readonly messageBody: string;
  readonly targetAudience: AnnouncementAudience;
  readonly status: AnnouncementStatus;
  readonly createdByAdmin: string;
  readonly createdAtUtc: string;
  readonly scheduledForUtc?: string;
  readonly publishedAtUtc?: string;
  readonly recipientGroupCount: number;
  readonly version: number;
}

export interface CreateAnnouncementDraft {
  readonly title: string;
  readonly targetAudience: AnnouncementAudience;
  readonly messageBody: string;
  readonly scheduledForUtc?: string;
  readonly publishImmediately: boolean;
}

export interface AdminDeliveryRecord {
  readonly id: string;
  readonly announcementId?: string;
  readonly sourceEventRef: string;
  readonly recipientDisplay: string;
  readonly recipientRole: string;
  readonly title: string;
  readonly channel: DeliveryChannel;
  readonly deliveryState: DeliveryOutcome;
  readonly attemptCount: number;
  readonly maxAttempts: number;
  readonly errorCode?: string;
  readonly lastAttemptAtUtc: string;
}

export interface NotificationsSnapshot {
  readonly notifications: readonly AdminNotificationItem[];
  readonly announcements: readonly AdminAnnouncementItem[];
  readonly deliveries: readonly AdminDeliveryRecord[];
}

export const PERMITTED_ANNOUNCEMENT_AUDIENCES: readonly AnnouncementAudience[] = [
  'All Users',
  'Verified Contractors',
  'Project Managers',
  'Consultants & Suppliers',
];

export const ALLOWED_ADMIN_NOTIFICATION_ROUTES: readonly string[] = [
  '/admin/dashboard',
  '/admin/users',
  '/admin/projects',
  '/admin/verification',
  '/admin/notifications',
  '/admin/audit',
  '/admin/settings',
];

export function isSafeInternalAdminRoute(route: string): boolean {
  const trimmed = route.trim();
  if (!trimmed || !trimmed.startsWith('/admin/')) {
    return false;
  }
  if (/[:\\]|\/\/|\.\./.test(trimmed)) {
    return false;
  }
  const basePath = trimmed.split(/[?#]/)[0];
  return ALLOWED_ADMIN_NOTIFICATION_ROUTES.includes(basePath);
}

export function validateAnnouncementDraft(
  draft: CreateAnnouncementDraft,
  nowMs: number = Date.now(),
): { valid: boolean; error?: string } {
  const title = draft.title.trim();
  const body = draft.messageBody.trim();

  if (title.length < 5 || title.length > 140) {
    return { valid: false, error: 'Announcement title must be between 5 and 140 characters.' };
  }
  if (!PERMITTED_ANNOUNCEMENT_AUDIENCES.includes(draft.targetAudience)) {
    return { valid: false, error: 'Select a valid permitted platform audience group.' };
  }
  if (body.length < 10 || body.length > 2000) {
    return { valid: false, error: 'Message body must be between 10 and 2000 characters.' };
  }
  if (!draft.publishImmediately) {
    const scheduleStr = draft.scheduledForUtc?.trim() ?? '';
    if (!scheduleStr) {
      return {
        valid: false,
        error: 'Provide a future schedule timestamp or switch to Immediate Publish.',
      };
    }
    const parsedMs = Date.parse(scheduleStr);
    if (!Number.isFinite(parsedMs) || parsedMs <= nowMs) {
      return { valid: false, error: 'Scheduled publish time must be strictly in the future.' };
    }
  }
  return { valid: true };
}

export function canRetryDelivery(record: AdminDeliveryRecord): boolean {
  return record.deliveryState === 'Failed' && record.attemptCount < record.maxAttempts;
}

export function maskRecipientIdentifier(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) {
    return '[REDACTED]';
  }
  if (trimmed.includes('@')) {
    const [local, domain] = trimmed.split('@');
    const prefix = local ? local.slice(0, 1) : '*';
    return `${prefix}***@${domain ?? 'redacted'}`;
  }
  if (/\d{4,}/.test(trimmed)) {
    return `${trimmed.slice(0, 3)}***${trimmed.slice(-2)}`;
  }
  return trimmed;
}
