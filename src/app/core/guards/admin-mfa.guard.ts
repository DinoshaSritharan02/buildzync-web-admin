import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { DEFAULT_ADMIN_LANDING_ROUTE, sanitizeAdminReturnUrl } from '../models/admin-auth.model';
import { AdminSessionService } from '../services/admin-session.service';

/**
 * UX-only route guard enforcing PlatformAdmin + MFA verified + unexpired session in UI navigation.
 * Authoritative security enforcement always occurs on the ASP.NET Core backend.
 */
export const adminMfaGuard: CanActivateFn = (_route, state) => {
  const sessionService = inject(AdminSessionService);
  const router = inject(Router);

  if (sessionService.hasPrivilegedAccess()) {
    return true;
  }

  const wasExpired = sessionService.isExpired();
  if (wasExpired) {
    sessionService.clearSession();
  }

  const safeReturnUrl = sanitizeAdminReturnUrl(state?.url);
  const queryParams: Record<string, string> = wasExpired
    ? { reason: 'session_expired' }
    : { mfa: 'required' };

  if (safeReturnUrl !== DEFAULT_ADMIN_LANDING_ROUTE) {
    queryParams['returnUrl'] = safeReturnUrl;
  }

  return router.createUrlTree(['/admin/auth'], { queryParams });
};

export const adminGuestGuard: CanActivateFn = () => {
  const sessionService = inject(AdminSessionService);
  const router = inject(Router);

  if (sessionService.hasPrivilegedAccess()) {
    return router.createUrlTree(['/admin/dashboard']);
  }

  return true;
};
