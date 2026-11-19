import { TestBed } from '@angular/core/testing';
import { ActivatedRouteSnapshot, provideRouter, RouterStateSnapshot, UrlTree } from '@angular/router';
import { AdminSessionService } from '../services/admin-session.service';
import { adminGuestGuard, adminMfaGuard } from './admin-mfa.guard';

describe('adminMfaGuard', () => {
  const dummyRoute = {} as ActivatedRouteSnapshot;
  const dummyState = { url: '/admin/dashboard' } as RouterStateSnapshot;

  it('redirects to /admin/auth?mfa=required when unauthenticated', () => {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    const result = TestBed.runInInjectionContext(() => adminMfaGuard(dummyRoute, dummyState));

    expect(result instanceof UrlTree).toBe(true);
    expect((result as UrlTree).toString()).toBe('/admin/auth?mfa=required');
  });

  it('allows navigation when PlatformAdmin session is MFA-verified', () => {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    const sessionService = TestBed.inject(AdminSessionService);
    sessionService.setSession({
      userId: 'adm-1',
      email: 'admin@buildzync.lk',
      fullName: 'Governance Admin',
      role: 'PlatformAdmin',
      mfaVerified: true,
      tokenVersion: 1,
      expiresAtUtc: '2026-11-19T14:00:00Z',
    });

    const result = TestBed.runInInjectionContext(() => adminMfaGuard(dummyRoute, dummyState));
    expect(result).toBe(true);
  });

  it('redirects authenticated MFA-verified admin away from /admin/auth', () => {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    const sessionService = TestBed.inject(AdminSessionService);
    sessionService.setSession({
      userId: 'adm-1',
      email: 'admin@buildzync.lk',
      fullName: 'Governance Admin',
      role: 'PlatformAdmin',
      mfaVerified: true,
      tokenVersion: 1,
      expiresAtUtc: '2026-11-19T14:00:00Z',
    });

    const result = TestBed.runInInjectionContext(() => adminGuestGuard(dummyRoute, dummyState));
    expect(result instanceof UrlTree).toBe(true);
    expect((result as UrlTree).toString()).toBe('/admin/dashboard');
  });
});
