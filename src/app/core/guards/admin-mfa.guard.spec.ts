import { TestBed } from '@angular/core/testing';
import { ActivatedRouteSnapshot, provideRouter, RouterStateSnapshot, UrlTree } from '@angular/router';
import { AdminSessionContext } from '../models/admin-auth.model';
import { AdminSessionService } from '../services/admin-session.service';
import { adminGuestGuard, adminMfaGuard } from './admin-mfa.guard';

describe('adminMfaGuard', () => {
  const dummyRoute = {} as ActivatedRouteSnapshot;
  const dummyState = { url: '/admin/dashboard' } as RouterStateSnapshot;
  const futureUtc = () => new Date(Date.now() + 3600_000).toISOString();

  it('redirects to /admin/auth?mfa=required when unauthenticated', () => {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    const result = TestBed.runInInjectionContext(() => adminMfaGuard(dummyRoute, dummyState));

    expect(result instanceof UrlTree).toBe(true);
    expect((result as UrlTree).toString()).toBe('/admin/auth?mfa=required');
  });

  it('preserves safe returnUrl when redirecting from deeper protected admin routes', () => {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    const deepState = { url: '/admin/verification' } as RouterStateSnapshot;
    const result = TestBed.runInInjectionContext(() => adminMfaGuard(dummyRoute, deepState));

    expect(result instanceof UrlTree).toBe(true);
    expect((result as UrlTree).toString()).toBe(
      '/admin/auth?mfa=required&returnUrl=%2Fadmin%2Fverification',
    );
  });

  it('denies non-PlatformAdmin or MFA-unverified fake sessions', () => {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    const sessionService = TestBed.inject(AdminSessionService);

    sessionService.setSession({
      userId: 'usr-fake',
      email: 'pm@contractor.lk',
      fullName: 'Fake PM',
      role: 'ContractorPM' as unknown as AdminSessionContext['role'],
      mfaVerified: true,
      tokenVersion: 1,
      expiresAtUtc: futureUtc(),
    });

    const roleDenied = TestBed.runInInjectionContext(() => adminMfaGuard(dummyRoute, dummyState));
    expect(roleDenied instanceof UrlTree).toBe(true);
    expect((roleDenied as UrlTree).toString()).toBe('/admin/auth?mfa=required');

    sessionService.setSession({
      userId: 'adm-1',
      email: 'admin@buildzync.lk',
      fullName: 'Admin',
      role: 'PlatformAdmin',
      mfaVerified: false,
      tokenVersion: 1,
      expiresAtUtc: futureUtc(),
    });

    const mfaDenied = TestBed.runInInjectionContext(() => adminMfaGuard(dummyRoute, dummyState));
    expect(mfaDenied instanceof UrlTree).toBe(true);
    expect((mfaDenied as UrlTree).toString()).toBe('/admin/auth?mfa=required');
  });

  it('redirects with reason=session_expired when stored session timestamp has elapsed', () => {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    const sessionService = TestBed.inject(AdminSessionService);
    const soonIso = new Date(Date.now() + 5_000).toISOString();

    sessionService.setSession({
      userId: 'adm-exp',
      email: 'admin@buildzync.lk',
      fullName: 'Expiring Admin',
      role: 'PlatformAdmin',
      mfaVerified: true,
      tokenVersion: 1,
      expiresAtUtc: soonIso,
    });

    const originalNow = Date.now;
    Date.now = () => originalNow() + 60_000;
    try {
      const usersState = { url: '/admin/users' } as RouterStateSnapshot;
      const result = TestBed.runInInjectionContext(() => adminMfaGuard(dummyRoute, usersState));
      expect(result instanceof UrlTree).toBe(true);
      expect((result as UrlTree).toString()).toBe(
        '/admin/auth?reason=session_expired&returnUrl=%2Fadmin%2Fusers',
      );
      expect(sessionService.session()).toBeNull();
    } finally {
      Date.now = originalNow;
    }
  });

  it('allows navigation when PlatformAdmin session is MFA-verified and unexpired', () => {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    const sessionService = TestBed.inject(AdminSessionService);
    sessionService.setSession({
      userId: 'adm-1',
      email: 'admin@buildzync.lk',
      fullName: 'Governance Admin',
      role: 'PlatformAdmin',
      mfaVerified: true,
      tokenVersion: 1,
      expiresAtUtc: futureUtc(),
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
      expiresAtUtc: futureUtc(),
    });

    const result = TestBed.runInInjectionContext(() => adminGuestGuard(dummyRoute, dummyState));
    expect(result instanceof UrlTree).toBe(true);
    expect((result as UrlTree).toString()).toBe('/admin/dashboard');
  });

  it('allows /admin/auth when session is unverified or expired', () => {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    const sessionService = TestBed.inject(AdminSessionService);
    sessionService.setSession({
      userId: 'adm-1',
      email: 'admin@buildzync.lk',
      fullName: 'Governance Admin',
      role: 'PlatformAdmin',
      mfaVerified: false,
      tokenVersion: 1,
      expiresAtUtc: futureUtc(),
    });

    const result = TestBed.runInInjectionContext(() => adminGuestGuard(dummyRoute, dummyState));
    expect(result).toBe(true);
  });
});
