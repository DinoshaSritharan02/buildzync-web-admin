import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AdminSessionService } from '../services/admin-session.service';

/**
 * UX-only route guard enforcing PlatformAdmin + MFA verified state in UI navigation.
 * Authoritative security enforcement always occurs on the ASP.NET Core backend.
 */
export const adminMfaGuard: CanActivateFn = () => {
  const sessionService = inject(AdminSessionService);
  const router = inject(Router);

  if (sessionService.hasPrivilegedAccess()) {
    return true;
  }

  return router.createUrlTree(['/admin/auth'], {
    queryParams: { mfa: 'required' },
  });
};

export const adminGuestGuard: CanActivateFn = () => {
  const sessionService = inject(AdminSessionService);
  const router = inject(Router);

  if (sessionService.hasPrivilegedAccess()) {
    return router.createUrlTree(['/admin/dashboard']);
  }

  return true;
};
