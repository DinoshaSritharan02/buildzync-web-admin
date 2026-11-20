import { TestBed } from '@angular/core/testing';
import { AdminSessionContext, sanitizeAdminReturnUrl } from '../models/admin-auth.model';
import { AdminSessionService } from './admin-session.service';

describe('AdminSessionService', () => {
  const futureUtc = () => new Date(Date.now() + 3600_000).toISOString();
  const pastUtc = () => new Date(Date.now() - 60_000).toISOString();

  it('grants privileged access only for active, MFA-verified, unexpired PlatformAdmin sessions', () => {
    TestBed.configureTestingModule({});
    const service = TestBed.inject(AdminSessionService);

    service.setSession({
      userId: 'adm-1',
      email: 'admin@buildzync.lk',
      fullName: 'Ajantha Perera',
      role: 'PlatformAdmin',
      mfaVerified: true,
      tokenVersion: 1,
      accountState: 'Active',
      expiresAtUtc: futureUtc(),
    });

    expect(service.hasPrivilegedAccess()).toBe(true);
    expect(service.isExpired()).toBe(false);
    expect(service.adminInitials()).toBe('AP');
  });

  it('rejects non-PlatformAdmin, unverified MFA, suspended accounts, and expired timestamps', () => {
    TestBed.configureTestingModule({});
    const service = TestBed.inject(AdminSessionService);

    service.setSession({
      userId: 'own-1',
      email: 'owner@example.lk',
      fullName: 'Owner',
      role: 'Owner' as unknown as AdminSessionContext['role'],
      mfaVerified: true,
      tokenVersion: 1,
      expiresAtUtc: futureUtc(),
    });
    expect(service.hasPrivilegedAccess()).toBe(false);

    service.setSession({
      userId: 'adm-2',
      email: 'admin@buildzync.lk',
      fullName: 'Admin',
      role: 'PlatformAdmin',
      mfaVerified: false,
      tokenVersion: 1,
      expiresAtUtc: futureUtc(),
    });
    expect(service.hasPrivilegedAccess()).toBe(false);

    service.setSession({
      userId: 'adm-3',
      email: 'admin@buildzync.lk',
      fullName: 'Suspended Admin',
      role: 'PlatformAdmin',
      mfaVerified: true,
      tokenVersion: 1,
      accountState: 'Suspended',
      expiresAtUtc: futureUtc(),
    });
    expect(service.hasPrivilegedAccess()).toBe(false);

    service.setSession({
      userId: 'adm-4',
      email: 'admin@buildzync.lk',
      fullName: 'Expired Admin',
      role: 'PlatformAdmin',
      mfaVerified: true,
      tokenVersion: 1,
      expiresAtUtc: pastUtc(),
    });
    expect(service.hasPrivilegedAccess()).toBe(false);
  });

  it('detects when an active session crosses its expiresAtUtc boundary', () => {
    TestBed.configureTestingModule({});
    const service = TestBed.inject(AdminSessionService);
    const now = Date.now();
    const soonIso = new Date(now + 10_000).toISOString();

    service.setSession(
      {
        userId: 'adm-5',
        email: 'admin@buildzync.lk',
        fullName: 'Short Session',
        role: 'PlatformAdmin',
        mfaVerified: true,
        tokenVersion: 1,
        expiresAtUtc: soonIso,
      },
      now,
    );

    expect(service.hasPrivilegedAccess(now + 5_000)).toBe(true);
    expect(service.isExpired(now + 15_000)).toBe(true);
    expect(service.hasPrivilegedAccess(now + 15_000)).toBe(false);
  });

  it('sanitizes returnUrl to prevent open redirects or /admin/auth loops', () => {
    expect(sanitizeAdminReturnUrl('https://evil.example/steal')).toBe('/admin/dashboard');
    expect(sanitizeAdminReturnUrl('//evil.example')).toBe('/admin/dashboard');
    expect(sanitizeAdminReturnUrl('/admin/auth?mfa=required')).toBe('/admin/dashboard');
    expect(sanitizeAdminReturnUrl('/admin/verification?status=PendingReview')).toBe(
      '/admin/verification?status=PendingReview',
    );
  });
});
