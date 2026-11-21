import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { of } from 'rxjs';
import { routes } from './app.routes';
import { ADMIN_AUTH_GATEWAY } from './core/ports/admin-auth.port';
import { ADMIN_GOVERNANCE_GATEWAY } from './core/ports/admin-governance.port';
import { AdminSessionService } from './core/services/admin-session.service';

describe('Admin App Routing (M0)', () => {
  const mockAuthGateway = {
    signIn: () => of({ challengeId: 'c1', expiresAtUtc: '', maskedEmail: 'a***@buildzync.lk' }),
    verifyMfa: () =>
      of({
        userId: 'adm-1',
        email: 'admin@buildzync.lk',
        fullName: 'Governance Admin',
        role: 'PlatformAdmin' as const,
        mfaVerified: true,
        tokenVersion: 1,
        expiresAtUtc: new Date(Date.now() + 3600_000).toISOString(),
      }),
    resendMfaChallenge: () =>
      of({ challengeId: 'c2', expiresAtUtc: '', maskedEmail: 'a***@buildzync.lk' }),
    startRecovery: () => of(void 0),
    completeRecovery: () => of(void 0),
    signOut: () => of(void 0),
  };

  const mockGovernanceGateway = {
    getDashboardSummary: () =>
      of({
        period: '30d' as const,
        totalNonAdminUsers: 24,
        totalProjectsCount: 9,
        pendingVerificationCount: 3,
        unreadNotificationsCount: 1,
        userGrowthPercent: 8,
        projectGrowthPercent: 12,
        roleDistribution: [],
      }),
    getUsers: () => of([]),
    getProjectsMetadata: () => of([]),
    getVerificationQueue: () => of([]),
    getAuditLogs: () => of([]),
  };

  function setupTestBed() {
    TestBed.configureTestingModule({
      providers: [
        provideRouter(routes),
        { provide: ADMIN_AUTH_GATEWAY, useValue: mockAuthGateway },
        { provide: ADMIN_GOVERNANCE_GATEWAY, useValue: mockGovernanceGateway },
      ],
    });
  }

  it('redirects unauthenticated root and protected /admin/dashboard requests to /admin/auth?mfa=required', async () => {
    setupTestBed();
    const harness = await RouterTestingHarness.create();

    await harness.navigateByUrl('/admin/dashboard');
    expect(harness.routeNativeElement?.textContent).toContain('Platform Admin Sign In');
  });

  it('blocks unverified MFA session from entering /admin/users and redirects to auth gateway', async () => {
    setupTestBed();
    const sessionService = TestBed.inject(AdminSessionService);
    sessionService.setSession({
      userId: 'adm-unverified',
      email: 'admin@buildzync.lk',
      fullName: 'Pending MFA',
      role: 'PlatformAdmin',
      mfaVerified: false,
      tokenVersion: 1,
      expiresAtUtc: new Date(Date.now() + 3600_000).toISOString(),
    });

    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/admin/users');
    expect(harness.routeNativeElement?.textContent).toContain('Platform Admin Sign In');
  });

  it('redirects unknown ** fallback routes through admin/dashboard protection cleanly', async () => {
    setupTestBed();
    const harness = await RouterTestingHarness.create();

    await harness.navigateByUrl('/non-existent/unknown-path');
    expect(harness.routeNativeElement?.textContent).toContain('Platform Admin Sign In');
  });

  it('renders /admin/dashboard and governance placeholder routes for verified PlatformAdmin', async () => {
    setupTestBed();
    const sessionService = TestBed.inject(AdminSessionService);
    sessionService.setSession({
      userId: 'adm-1',
      email: 'admin@buildzync.lk',
      fullName: 'Governance Admin',
      role: 'PlatformAdmin',
      mfaVerified: true,
      tokenVersion: 1,
      expiresAtUtc: new Date(Date.now() + 3600_000).toISOString(),
    });

    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/admin/dashboard');
    expect(harness.routeNativeElement?.textContent).toContain('Platform Dashboard');

    await harness.navigateByUrl('/admin/verification');
    expect(harness.routeNativeElement?.textContent).toContain('ADM-SCR-006');
    expect(harness.routeNativeElement?.textContent).toContain(
      'Business Verification & Compliance Queue',
    );
  });
});
