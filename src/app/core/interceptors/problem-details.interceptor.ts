import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, finalize, throwError } from 'rxjs';
import { ApiProblemError, normalizeProblemDetails } from '../models/problem-details.model';
import { AdminSessionService } from '../services/admin-session.service';
import { LoadingStateService } from '../services/loading-state.service';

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
 * - Clears session & redirects on 401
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

  const tracedReq = req.clone({ headers });
  loadingService.begin();

  return next(tracedReq).pipe(
    catchError((error: unknown) => {
      if (error instanceof HttpErrorResponse) {
        const problem = normalizeProblemDetails(error.error, error.status || 500);
        if (error.status === 401) {
          sessionService.clearSession();
          void router.navigate(['/admin/auth'], {
            queryParams: { reason: 'session_expired' },
          });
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
