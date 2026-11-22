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
import { HttpVerificationRepository } from './features/verification/data/http-verification.repository';
import { MockVerificationRepository } from './features/verification/data/mock-verification.repository';
import { VERIFICATION_REPOSITORY } from './features/verification/domain/verification.repository';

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
  ],
};
