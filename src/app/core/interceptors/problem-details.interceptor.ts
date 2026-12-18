import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Router } from '@angular/router';
import { Observable, catchError, finalize, of, shareReplay, switchMap, throwError } from 'rxjs';
import { ADMIN_API_BASE_PATH, ADMIN_API_ENDPOINTS } from '../config/api-endpoints';
import {
  AdminSessionContext,
  DEFAULT_ADMIN_LANDING_ROUTE,
  sanitizeAdminReturnUrl,
} from '../models/admin-auth.model';
import { ApiProblemError, normalizeProblemDetails } from '../models/problem-details.model';
import { ADMIN_AUTH_GATEWAY, AdminAuthGateway } from '../ports/admin-auth.port';
import { AdminLiveSyncService } from '../services/admin-live-sync.service';
import { AdminSessionService } from '../services/admin-session.service';
import { LoadingStateService } from '../services/loading-state.service';

const PUBLIC_AUTH_URLS: readonly string[] = [
  ADMIN_API_ENDPOINTS.auth.signIn,
  ADMIN_API_ENDPOINTS.auth.mfaVerify,
  ADMIN_API_ENDPOINTS.auth.recoveryStart,
  ADMIN_API_ENDPOINTS.auth.recoveryVerify,
  ADMIN_API_ENDPOINTS.auth.recoveryComplete,
  ADMIN_API_ENDPOINTS.auth.csrf,
  ADMIN_API_ENDPOINTS.auth.refreshSession,
  ADMIN_API_ENDPOINTS.auth.signOut,
  '/auth/sign-in',
  '/auth/mfa/verify',
  '/auth/admin/sign-in',
  '/auth/admin/mfa/verify',
  '/auth/recovery/start',
  '/auth/recovery/verify',
  '/auth/recovery/complete',
  '/auth/session/csrf',
  '/auth/session/refresh',
  '/auth/sign-out',
];

function isPublicOrLifecycleAuthRequest(url: string): boolean {
  return PUBLIC_AUTH_URLS.some((endpoint) => url.includes(endpoint));
}

function createCorrelationId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `adm-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

/**
 * Coordinates single-flight CSRF bootstrap + cookie refresh rotation across concurrent 401 responses.
 */
@Injectable({ providedIn: 'root' })
export class AdminTokenRefreshCoordinator {
  private inFlightRefresh$: Observable<AdminSessionContext> | null = null;

  refresh(
    gateway: AdminAuthGateway,
    sessionService: AdminSessionService,
  ): Observable<AdminSessionContext> {
    if (this.inFlightRefresh$) {
      return this.inFlightRefresh$;
    }

    const csrf$ = gateway.bootstrapCsrf
      ? gateway.bootstrapCsrf().pipe(catchError(() => of({ csrfToken: '' })))
      : of({ csrfToken: '' });

    this.inFlightRefresh$ = csrf$.pipe(
      switchMap(({ csrfToken }) => gateway.refreshSession(csrfToken || undefined)),
      switchMap((refreshed) => {
        sessionService.setSession(refreshed);
        if (!sessionService.hasPrivilegedAccess() || !refreshed.accessToken) {
          return throwError(
            () =>
              new ApiProblemError({
                type: 'https://buildzync.example/problems/unauthorized',
                title: 'Session refresh rejected',
                status: 401,
                detail: 'Administrative session could not be renewed.',
                errorCode: 'SESSION_REFRESH_REJECTED',
              }),
          );
        }
        return of(refreshed);
      }),
      finalize(() => {
        this.inFlightRefresh$ = null;
      }),
      shareReplay(1),
    );

    return this.inFlightRefresh$;
  }
}

function expireSessionAndRedirect(sessionService: AdminSessionService, router: Router): void {
  sessionService.clearSession();
  const safeReturnUrl = sanitizeAdminReturnUrl(router.url);
  const queryParams: Record<string, string> = { reason: 'session_expired' };
  if (safeReturnUrl !== DEFAULT_ADMIN_LANDING_ROUTE) {
    queryParams['returnUrl'] = safeReturnUrl;
  }
  void router.navigate(['/admin/auth'], { queryParams });
}

/**
 * Shared HTTP interceptor:
 * - Attaches X-Correlation-ID and in-memory bearer token (if present)
 * - Tracks global LoadingStateService
 * - Performs single-flight silent CSRF + cookie refresh retry once on expired protected-route 401
 * - Clears session & redirects on irrecoverable protected-route 401
 * - Normalizes errors to RFC 9457 ApiProblemError
 */
export const problemDetailsInterceptor: HttpInterceptorFn = (req, next) => {
  const sessionService = inject(AdminSessionService);
  const loadingService = inject(LoadingStateService);
  const liveSyncService = inject(AdminLiveSyncService);
  const router = inject(Router);
  const authGateway = inject(ADMIN_AUTH_GATEWAY, { optional: true });
  const refreshCoordinator = inject(AdminTokenRefreshCoordinator);

  const token = sessionService.session()?.accessToken;
  let headers = req.headers.set('X-Correlation-ID', createCorrelationId());
  if (token && !headers.has('Authorization')) {
    headers = headers.set('Authorization', `Bearer ${token}`);
  }

  const trimmedBase = ADMIN_API_BASE_PATH.replace(/\/+$/, '');
  const isAbsoluteBase =
    trimmedBase.startsWith('http://') || trimmedBase.startsWith('https://');
  const apiOrigin = isAbsoluteBase ? trimmedBase.replace(/\/v1$/, '') : '';
  const resolvedUrl =
    isAbsoluteBase && (req.url === '/v1' || req.url.startsWith('/v1/'))
      ? `${apiOrigin}${req.url}`
      : req.url;

  const tracedReq = req.clone({ url: resolvedUrl, headers });
  const isSilent = liveSyncService.isSilentActive;
  if (!isSilent) {
    loadingService.begin();
  }

  return next(tracedReq).pipe(
    catchError((error: unknown) => {
      if (error instanceof HttpErrorResponse) {
        const problem = normalizeProblemDetails(error.error, error.status || 500);
        const canAttemptRefresh =
          error.status === 401 &&
          !isPublicOrLifecycleAuthRequest(req.url) &&
          !req.headers.has('X-BuildZync-Retried') &&
          sessionService.session() !== null &&
          authGateway !== null &&
          typeof authGateway.refreshSession === 'function';

        if (canAttemptRefresh) {
          return refreshCoordinator.refresh(authGateway, sessionService).pipe(
            switchMap((refreshed) => {
              const retryReq = req.clone({
                url: resolvedUrl,
                headers: req.headers
                  .set('X-Correlation-ID', createCorrelationId())
                  .set('X-BuildZync-Retried', '1')
                  .set('Authorization', `Bearer ${refreshed.accessToken}`),
              });
              return next(retryReq).pipe(
                catchError((retryErr: unknown) => {
                  if (retryErr instanceof ApiProblemError) {
                    return throwError(() => retryErr);
                  }
                  if (retryErr instanceof HttpErrorResponse) {
                    const retryProblem = normalizeProblemDetails(retryErr.error, retryErr.status || 500);
                    if (retryErr.status === 401) {
                      expireSessionAndRedirect(sessionService, router);
                    }
                    return throwError(() => new ApiProblemError(retryProblem));
                  }
                  return throwError(
                    () => new ApiProblemError(normalizeProblemDetails(retryErr, 500)),
                  );
                }),
              );
            }),
            catchError((refreshErr: unknown) => {
              const refreshStatus =
                refreshErr instanceof ApiProblemError
                  ? refreshErr.problem.status
                  : refreshErr instanceof HttpErrorResponse
                    ? refreshErr.status
                    : 0;
              if (refreshStatus === 401 || refreshStatus === 403) {
                expireSessionAndRedirect(sessionService, router);
              }
              if (refreshErr instanceof ApiProblemError) {
                return throwError(() => refreshErr);
              }
              return throwError(() => new ApiProblemError(problem));
            }),
          );
        }

        if (error.status === 401 && !isPublicOrLifecycleAuthRequest(req.url)) {
          expireSessionAndRedirect(sessionService, router);
        }
        return throwError(() => new ApiProblemError(problem));
      }
      return throwError(
        () => new ApiProblemError(normalizeProblemDetails(error, 500)),
      );
    }),
    finalize(() => {
      if (!isSilent) {
        loadingService.end();
      }
    }),
  );
};
