import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { ApplicationConfig, isDevMode, provideBrowserGlobalErrorListeners } from '@angular/core';
import { provideRouter } from '@angular/router';
import { routes } from './app.routes';
import { HttpAdminAuthAdapter } from './core/adapters/http-admin-auth.adapter';
import { HttpAdminGovernanceAdapter } from './core/adapters/http-admin-governance.adapter';
import { MockAdminAuthAdapter } from './core/adapters/mock-admin-auth.adapter';
import { MockAdminGovernanceAdapter } from './core/adapters/mock-admin-governance.adapter';
import { problemDetailsInterceptor } from './core/interceptors/problem-details.interceptor';
import { ADMIN_AUTH_GATEWAY } from './core/ports/admin-auth.port';
import { ADMIN_GOVERNANCE_GATEWAY } from './core/ports/admin-governance.port';
import { HttpDashboardRepository } from './features/dashboard/data/http-dashboard.repository';
import { MockDashboardRepository } from './features/dashboard/data/mock-dashboard.repository';
import { DASHBOARD_REPOSITORY } from './features/dashboard/domain/dashboard.repository';
import { HttpProjectsRepository } from './features/projects/data/http-projects.repository';
import { MockProjectsRepository } from './features/projects/data/mock-projects.repository';
import { PROJECTS_REPOSITORY } from './features/projects/domain/projects.repository';
import { HttpUsersRepository } from './features/users/data/http-users.repository';
import { MockUsersRepository } from './features/users/data/mock-users.repository';
import { USERS_REPOSITORY } from './features/users/domain/users.repository';
import { HttpVerificationRepository } from './features/verification/data/http-verification.repository';
import { MockVerificationRepository } from './features/verification/data/mock-verification.repository';
import { VERIFICATION_REPOSITORY } from './features/verification/domain/verification.repository';
import { HttpNotificationsRepository } from './features/notifications/data/http-notifications.repository';
import { MockNotificationsRepository } from './features/notifications/data/mock-notifications.repository';
import { NOTIFICATIONS_REPOSITORY } from './features/notifications/domain/notifications.repository';
import { HttpAuditRepository } from './features/audit/data/http-audit.repository';
import { MockAuditRepository } from './features/audit/data/mock-audit.repository';
import { AUDIT_REPOSITORY } from './features/audit/domain/audit.repository';
import { HttpSettingsRepository } from './features/settings/data/http-settings.repository';
import { MockSettingsRepository } from './features/settings/data/mock-settings.repository';
import { SETTINGS_REPOSITORY } from './features/settings/domain/settings.repository';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideRouter(routes),
    provideHttpClient(withInterceptors([problemDetailsInterceptor])),
    HttpAdminAuthAdapter,
    MockAdminAuthAdapter,
    HttpAdminGovernanceAdapter,
    MockAdminGovernanceAdapter,
    HttpVerificationRepository,
    MockVerificationRepository,
    HttpUsersRepository,
    MockUsersRepository,
    HttpProjectsRepository,
    MockProjectsRepository,
    HttpDashboardRepository,
    MockDashboardRepository,
    HttpNotificationsRepository,
    MockNotificationsRepository,
    HttpAuditRepository,
    MockAuditRepository,
    HttpSettingsRepository,
    MockSettingsRepository,
    {
      provide: ADMIN_AUTH_GATEWAY,
      useFactory: (httpAdapter: HttpAdminAuthAdapter, mockAdapter: MockAdminAuthAdapter) =>
        isDevMode() ? mockAdapter : httpAdapter,
      deps: [HttpAdminAuthAdapter, MockAdminAuthAdapter],
    },
    {
      provide: ADMIN_GOVERNANCE_GATEWAY,
      useFactory: (
        httpAdapter: HttpAdminGovernanceAdapter,
        mockAdapter: MockAdminGovernanceAdapter,
      ) => (isDevMode() ? mockAdapter : httpAdapter),
      deps: [HttpAdminGovernanceAdapter, MockAdminGovernanceAdapter],
    },
    {
      provide: VERIFICATION_REPOSITORY,
      useFactory: (
        httpRepo: HttpVerificationRepository,
        mockRepo: MockVerificationRepository,
      ) => (isDevMode() ? mockRepo : httpRepo),
      deps: [HttpVerificationRepository, MockVerificationRepository],
    },
    {
      provide: USERS_REPOSITORY,
      useFactory: (httpRepo: HttpUsersRepository, mockRepo: MockUsersRepository) =>
        isDevMode() ? mockRepo : httpRepo,
      deps: [HttpUsersRepository, MockUsersRepository],
    },
    {
      provide: PROJECTS_REPOSITORY,
      useFactory: (httpRepo: HttpProjectsRepository, mockRepo: MockProjectsRepository) =>
        isDevMode() ? mockRepo : httpRepo,
      deps: [HttpProjectsRepository, MockProjectsRepository],
    },
    {
      provide: DASHBOARD_REPOSITORY,
      useFactory: (httpRepo: HttpDashboardRepository, mockRepo: MockDashboardRepository) =>
        isDevMode() ? mockRepo : httpRepo,
      deps: [HttpDashboardRepository, MockDashboardRepository],
    },
    {
      provide: NOTIFICATIONS_REPOSITORY,
      useFactory: (httpRepo: HttpNotificationsRepository, mockRepo: MockNotificationsRepository) =>
        isDevMode() ? mockRepo : httpRepo,
      deps: [HttpNotificationsRepository, MockNotificationsRepository],
    },
    {
      provide: AUDIT_REPOSITORY,
      useFactory: (httpRepo: HttpAuditRepository, mockRepo: MockAuditRepository) =>
        isDevMode() ? mockRepo : httpRepo,
      deps: [HttpAuditRepository, MockAuditRepository],
    },
    {
      provide: SETTINGS_REPOSITORY,
      useFactory: (httpRepo: HttpSettingsRepository, mockRepo: MockSettingsRepository) =>
        isDevMode() ? mockRepo : httpRepo,
      deps: [HttpSettingsRepository, MockSettingsRepository],
    },
  ],
};
