import { environment } from '../../../environments/environment';

/**
 * Registered API v2.4 endpoint anchors consumed by Platform Admin Angular.
 * Uses `/v1` via proxy in local dev and full cloud API URL in production builds.
 */
export const ADMIN_API_BASE_PATH = environment.apiBaseUrl;

export const ADMIN_API_ENDPOINTS = {
  auth: {
    signIn: `${ADMIN_API_BASE_PATH}/auth/admin/sign-in`,
    mfaVerify: `${ADMIN_API_BASE_PATH}/auth/admin/mfa/verify`,
    csrf: `${ADMIN_API_BASE_PATH}/auth/session/csrf`,
    refreshSession: `${ADMIN_API_BASE_PATH}/auth/session/refresh`,
    signOut: `${ADMIN_API_BASE_PATH}/auth/sign-out`,
    recoveryStart: `${ADMIN_API_BASE_PATH}/auth/recovery/start`,
    recoveryVerify: `${ADMIN_API_BASE_PATH}/auth/recovery/verify`,
    recoveryComplete: `${ADMIN_API_BASE_PATH}/auth/recovery/complete`,
    me: `${ADMIN_API_BASE_PATH}/me`,
    sessions: `${ADMIN_API_BASE_PATH}/me/sessions`,
  },
  governance: {
    /**
     * Provisional API v2.4 anchor (GAP-ADM-01 P1): register notes `month`;
     * `30d` / `90d` / `all` period filtering requires Dev2 contract freeze.
     */
    dashboard: `${ADMIN_API_BASE_PATH}/admin/dashboard`,
    users: `${ADMIN_API_BASE_PATH}/admin/users`,
    userById: (userId: string) => `${ADMIN_API_BASE_PATH}/admin/users/${encodeURIComponent(userId)}`,
    restrictUser: (userId: string) =>
      `${ADMIN_API_BASE_PATH}/admin/users/${encodeURIComponent(userId)}/restrict`,
    reactivateUser: (userId: string) =>
      `${ADMIN_API_BASE_PATH}/admin/users/${encodeURIComponent(userId)}/reactivate`,
    organisations: `${ADMIN_API_BASE_PATH}/admin/organisations`,
    organisationLandingVisibility: (organisationId: string) =>
      `${ADMIN_API_BASE_PATH}/admin/organisations/${encodeURIComponent(organisationId)}/landing-visibility`,
    /**
     * Provisional verification list split (`api_contract_index.md` §3 lists `/verification-queue`,
     * while `Admin_API_Gap_Register.csv` GAP-ADM-04/06 cites `/verification-submissions`);
     * exact queue vs submissions contract remains pending Dev2 freeze.
     */
    verificationQueue: `${ADMIN_API_BASE_PATH}/admin/verification-queue`,
    verificationSubmissions: `${ADMIN_API_BASE_PATH}/admin/verification-submissions`,
    verificationSubmissionById: (submissionId: string) =>
      `${ADMIN_API_BASE_PATH}/admin/verification-submissions/${encodeURIComponent(submissionId)}`,
    verificationDecision: (submissionId: string) =>
      `${ADMIN_API_BASE_PATH}/admin/verification-submissions/${encodeURIComponent(submissionId)}/decision`,
    projects: `${ADMIN_API_BASE_PATH}/admin/projects`,
    projectById: (projectId: string) =>
      `${ADMIN_API_BASE_PATH}/admin/projects/${encodeURIComponent(projectId)}`,
    holdProject: (projectId: string) =>
      `${ADMIN_API_BASE_PATH}/admin/projects/${encodeURIComponent(projectId)}/hold`,
    resumeProject: (projectId: string) =>
      `${ADMIN_API_BASE_PATH}/admin/projects/${encodeURIComponent(projectId)}/resume`,
    announcements: `${ADMIN_API_BASE_PATH}/admin/announcements`,
    announcementById: (announcementId: string) =>
      `${ADMIN_API_BASE_PATH}/admin/announcements/${encodeURIComponent(announcementId)}`,
    publishAnnouncement: (announcementId: string) =>
      `${ADMIN_API_BASE_PATH}/admin/announcements/${encodeURIComponent(announcementId)}/publish`,
    announcementDelivery: (announcementId: string) =>
      `${ADMIN_API_BASE_PATH}/admin/announcements/${encodeURIComponent(announcementId)}/delivery`,
    retryAnnouncementDelivery: (deliveryId: string) =>
      `${ADMIN_API_BASE_PATH}/admin/announcements/deliveries/${encodeURIComponent(deliveryId)}/retry`,
    notifications: `${ADMIN_API_BASE_PATH}/admin/notifications`,
    markNotificationRead: (notificationId: string) =>
      `${ADMIN_API_BASE_PATH}/admin/notifications/${encodeURIComponent(notificationId)}/read`,
    markAllNotificationsRead: `${ADMIN_API_BASE_PATH}/admin/notifications/read-all`,
    auditLogs: `${ADMIN_API_BASE_PATH}/admin/audit-logs`,
    auditLogById: (auditEventId: string) =>
      `${ADMIN_API_BASE_PATH}/admin/audit-logs/${encodeURIComponent(auditEventId)}`,
    notificationTemplates: `${ADMIN_API_BASE_PATH}/admin/notification-templates`,
    notificationTemplateById: (templateId: string) =>
      `${ADMIN_API_BASE_PATH}/admin/notification-templates/${encodeURIComponent(templateId)}`,
    publishNotificationTemplate: (templateId: string) =>
      `${ADMIN_API_BASE_PATH}/admin/notification-templates/${encodeURIComponent(templateId)}/publish`,
    policies: `${ADMIN_API_BASE_PATH}/admin/policies`,
    categories: `${ADMIN_API_BASE_PATH}/admin/categories`,
    toggleCategory: (categoryId: string) =>
      `${ADMIN_API_BASE_PATH}/admin/categories/${encodeURIComponent(categoryId)}/toggle`,
    profile: `${ADMIN_API_BASE_PATH}/admin/profile`,
    settings: `${ADMIN_API_BASE_PATH}/admin/settings`,
    settingByKey: (settingKey: string) =>
      `${ADMIN_API_BASE_PATH}/admin/settings/${encodeURIComponent(settingKey)}`,
  },
} as const;
