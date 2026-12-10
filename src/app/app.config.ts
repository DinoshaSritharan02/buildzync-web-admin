import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { ApplicationConfig, inject, provideAppInitializer, provideBrowserGlobalErrorListeners } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { provideRouter } from '@angular/router';
import { routes } from './app.routes';
import { HttpAdminAuthAdapter } from './core/adapters/http-admin-auth.adapter';
import { HttpAdminGovernanceAdapter } from './core/adapters/http-admin-governance.adapter';
import { problemDetailsInterceptor } from './core/interceptors/problem-details.interceptor';
import { ADMIN_AUTH_GATEWAY } from './core/ports/admin-auth.port';
import { ADMIN_GOVERNANCE_GATEWAY } from './core/ports/admin-governance.port';
import { HttpDashboardRepository } from './features/dashboard/data/http-dashboard.repository';
import { DASHBOARD_REPOSITORY } from './features/dashboard/domain/dashboard.repository';
import { HttpProjectsRepository } from './features/projects/data/http-projects.repository';
import { PROJECTS_REPOSITORY } from './features/projects/domain/projects.repository';
import { HttpUsersRepository } from './features/users/data/http-users.repository';
import { USERS_REPOSITORY } from './features/users/domain/users.repository';
import { HttpVerificationRepository } from './features/verification/data/http-verification.repository';
import { VERIFICATION_REPOSITORY } from './features/verification/domain/verification.repository';
import { HttpNotificationsRepository } from './features/notifications/data/http-notifications.repository';
import { NOTIFICATIONS_REPOSITORY } from './features/notifications/domain/notifications.repository';
import { HttpAuditRepository } from './features/audit/data/http-audit.repository';
import { AUDIT_REPOSITORY } from './features/audit/domain/audit.repository';
import { HttpSettingsRepository } from './features/settings/data/http-settings.repository';
import { SETTINGS_REPOSITORY } from './features/settings/domain/settings.repository';
import { AdminSessionService } from './core/services/admin-session.service';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideAppInitializer(async () => {
      const authGateway = inject(ADMIN_AUTH_GATEWAY);
      const sessionService = inject(AdminSessionService);
      try {
        const csrf = await firstValueFrom(authGateway.bootstrapCsrf!());
        const session = await firstValueFrom(authGateway.refreshSession(csrf.csrfToken));
        sessionService.setSession(session);
      } catch {
        sessionService.clearSession();
      }
    }),
    provideRouter(routes),
    provideHttpClient(withInterceptors([problemDetailsInterceptor])),
    HttpAdminAuthAdapter,
    HttpAdminGovernanceAdapter,
    HttpVerificationRepository,
    HttpUsersRepository,
    HttpProjectsRepository,
    HttpDashboardRepository,
    HttpNotificationsRepository,
    HttpAuditRepository,
    HttpSettingsRepository,
    {
      provide: ADMIN_AUTH_GATEWAY,
      useExisting: HttpAdminAuthAdapter,
    },
    {
      provide: ADMIN_GOVERNANCE_GATEWAY,
      useExisting: HttpAdminGovernanceAdapter,
    },
    {
      provide: VERIFICATION_REPOSITORY,
      useExisting: HttpVerificationRepository,
    },
    {
      provide: USERS_REPOSITORY,
      useExisting: HttpUsersRepository,
    },
    {
      provide: PROJECTS_REPOSITORY,
      useExisting: HttpProjectsRepository,
    },
    {
      provide: DASHBOARD_REPOSITORY,
      useExisting: HttpDashboardRepository,
    },
    {
      provide: NOTIFICATIONS_REPOSITORY,
      useExisting: HttpNotificationsRepository,
    },
    {
      provide: AUDIT_REPOSITORY,
      useExisting: HttpAuditRepository,
    },
    {
      provide: SETTINGS_REPOSITORY,
      useExisting: HttpSettingsRepository,
    },
  ],
};
