import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, finalize, throwError } from 'rxjs';
import { ADMIN_API_BASE_PATH, ADMIN_API_ENDPOINTS } from '../config/api-endpoints';
import { DEFAULT_ADMIN_LANDING_ROUTE, sanitizeAdminReturnUrl } from '../models/admin-auth.model';
import { ApiProblemError, normalizeProblemDetails } from '../models/problem-details.model';
import { AdminSessionService } from '../services/admin-session.service';
import { LoadingStateService } from '../services/loading-state.service';

const PUBLIC_AUTH_URLS: readonly string[] = [
  ADMIN_API_ENDPOINTS.auth.signIn,
  ADMIN_API_ENDPOINTS.auth.mfaVerify,
  ADMIN_API_ENDPOINTS.auth.recoveryStart,
  ADMIN_API_ENDPOINTS.auth.recoveryComplete,
  '/auth/sign-in',
  '/auth/mfa/verify',
  '/auth/admin/sign-in',
  '/auth/admin/mfa/verify',
];

function isPublicAuthRequest(url: string): boolean {
  return PUBLIC_AUTH_URLS.some((endpoint) => url.includes(endpoint));
}

function createCorrelationId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `adm-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

/**
 * Shared HTTP interceptor:
 * - Attaches X-Correlation-ID and in-memory bearer token (if present)
 * - Tracks global LoadingStateService
 * - Clears session & redirects on protected-route 401 (skips public credential/MFA attempts)
 * - Normalizes errors to RFC 9457 ApiProblemError
 */
export const problemDetailsInterceptor: HttpInterceptorFn = (req, next) => {
  const sessionService = inject(AdminSessionService);
  const loadingService = inject(LoadingStateService);
  const router = inject(Router);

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
  loadingService.begin();

  return next(tracedReq).pipe(
    catchError((error: unknown) => {
      if (error instanceof HttpErrorResponse) {
        const problem = normalizeProblemDetails(error.error, error.status || 500);
        if (error.status === 401 && !isPublicAuthRequest(req.url)) {
          sessionService.clearSession();
          const safeReturnUrl = sanitizeAdminReturnUrl(router.url);
          const queryParams: Record<string, string> = { reason: 'session_expired' };
          if (safeReturnUrl !== DEFAULT_ADMIN_LANDING_ROUTE) {
            queryParams['returnUrl'] = safeReturnUrl;
          }
          void router.navigate(['/admin/auth'], { queryParams });
        }
        return throwError(() => new ApiProblemError(problem));
      }
      return throwError(
        () => new ApiProblemError(normalizeProblemDetails(error, 500)),
      );
    }),
    finalize(() => loadingService.end()),
  );
};
