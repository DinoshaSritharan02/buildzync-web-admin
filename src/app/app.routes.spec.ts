import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { of } from 'rxjs';
import { routes } from './app.routes';
import { ADMIN_ALLOW_MOCK_ADAPTERS } from './core/adapters/mock-admin-governance.adapter';
import { ADMIN_AUTH_GATEWAY } from './core/ports/admin-auth.port';
import { ADMIN_GOVERNANCE_GATEWAY } from './core/ports/admin-governance.port';
import { AdminSessionService } from './core/services/admin-session.service';
import { MockDashboardRepository } from './features/dashboard/data/mock-dashboard.repository';
import { DASHBOARD_REPOSITORY } from './features/dashboard/domain/dashboard.repository';
import { MockProjectsRepository } from './features/projects/data/mock-projects.repository';
import { PROJECTS_REPOSITORY } from './features/projects/domain/projects.repository';
import { MockUsersRepository } from './features/users/data/mock-users.repository';
import { USERS_REPOSITORY } from './features/users/domain/users.repository';
import { MockVerificationRepository } from './features/verification/data/mock-verification.repository';
import { VERIFICATION_REPOSITORY } from './features/verification/domain/verification.repository';
import { MockNotificationsRepository } from './features/notifications/data/mock-notifications.repository';
import { NOTIFICATIONS_REPOSITORY } from './features/notifications/domain/notifications.repository';
import { MockAuditRepository } from './features/audit/data/mock-audit.repository';
import { AUDIT_REPOSITORY } from './features/audit/domain/audit.repository';
import { MockSettingsRepository } from './features/settings/data/mock-settings.repository';
import { SETTINGS_REPOSITORY } from './features/settings/domain/settings.repository';

describe('Admin App Routing (M0 / M1 / M7)', () => {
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
        pendingVerificationCount: 4,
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
        MockVerificationRepository,
        MockUsersRepository,
        MockProjectsRepository,
        MockDashboardRepository,
        MockNotificationsRepository,
        MockAuditRepository,
        MockSettingsRepository,
        { provide: ADMIN_ALLOW_MOCK_ADAPTERS, useValue: true },
        { provide: ADMIN_AUTH_GATEWAY, useValue: mockAuthGateway },
        { provide: ADMIN_GOVERNANCE_GATEWAY, useValue: mockGovernanceGateway },
        { provide: VERIFICATION_REPOSITORY, useExisting: MockVerificationRepository },
        { provide: USERS_REPOSITORY, useExisting: MockUsersRepository },
        { provide: PROJECTS_REPOSITORY, useExisting: MockProjectsRepository },
        { provide: DASHBOARD_REPOSITORY, useExisting: MockDashboardRepository },
        { provide: NOTIFICATIONS_REPOSITORY, useExisting: MockNotificationsRepository },
        { provide: AUDIT_REPOSITORY, useExisting: MockAuditRepository },
        { provide: SETTINGS_REPOSITORY, useExisting: MockSettingsRepository },
      ],
    });
  }

  it('redirects unauthenticated requests to /admin/dashboard, /admin/users, and /admin/projects to /admin/auth?mfa=required', async () => {
    setupTestBed();
    const harness = await RouterTestingHarness.create();

    await harness.navigateByUrl('/admin/dashboard');
    expect(harness.routeNativeElement?.textContent).toContain('Platform Admin Sign In');

    await harness.navigateByUrl('/admin/users');
    expect(harness.routeNativeElement?.textContent).toContain('Platform Admin Sign In');

    await harness.navigateByUrl('/admin/projects');
    expect(harness.routeNativeElement?.textContent).toContain('Platform Admin Sign In');
  });

  it('blocks unverified MFA, suspended Admin, and non-PlatformAdmin sessions from M7-08 & M7-07 routes', async () => {
    setupTestBed();
    const sessionService = TestBed.inject(AdminSessionService);
    const harness = await RouterTestingHarness.create();

    sessionService.setSession({
      userId: 'adm-unverified',
      email: 'admin@buildzync.lk',
      fullName: 'Pending MFA',
      role: 'PlatformAdmin',
      mfaVerified: false,
      tokenVersion: 1,
      expiresAtUtc: new Date(Date.now() + 3600_000).toISOString(),
    });
    await harness.navigateByUrl('/admin/users');
    expect(harness.routeNativeElement?.textContent).toContain('Platform Admin Sign In');

    sessionService.setSession({
      userId: 'adm-suspended',
      email: 'suspended@buildzync.lk',
      fullName: 'Suspended Admin',
      role: 'PlatformAdmin',
      mfaVerified: true,
      accountState: 'Suspended',
      tokenVersion: 2,
      expiresAtUtc: new Date(Date.now() + 3600_000).toISOString(),
    });
    await harness.navigateByUrl('/admin/projects');
    expect(harness.routeNativeElement?.textContent).toContain('Platform Admin Sign In');

    sessionService.setSession({
      userId: 'usr-contractor',
      email: 'contractor@buildzync.lk',
      fullName: 'Non Admin User',
      role: 'Contractor' as never,
      mfaVerified: true,
      tokenVersion: 1,
      expiresAtUtc: new Date(Date.now() + 3600_000).toISOString(),
    });
    await harness.navigateByUrl('/admin/verification');
    expect(harness.routeNativeElement?.textContent).toContain('Platform Admin Sign In');
  });

  it('redirects unknown ** fallback routes through admin/dashboard protection cleanly', async () => {
    setupTestBed();
    const harness = await RouterTestingHarness.create();

    await harness.navigateByUrl('/non-existent/unknown-path');
    expect(harness.routeNativeElement?.textContent).toContain('Platform Admin Sign In');
  });

  it('renders live M7-08 (/admin/dashboard, /admin/users, /admin/projects) and M7-07 (/admin/verification) routes for verified PlatformAdmin', async () => {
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
    expect(harness.routeNativeElement?.textContent).toContain('Account Registrations');

    await harness.navigateByUrl('/admin/users');
    expect(harness.routeNativeElement?.textContent).toContain('Users & Organisations Directory');
    expect(harness.routeNativeElement?.textContent).toContain('USR-PM-201');

    await harness.navigateByUrl('/admin/projects');
    expect(harness.routeNativeElement?.textContent).toContain('Projects Oversight');
    expect(harness.routeNativeElement?.textContent).toContain('PRJ-2026-001');

    await harness.navigateByUrl('/admin/verification');
    expect(harness.routeNativeElement?.textContent).toContain('Business Verification Queue');
    expect(harness.routeNativeElement?.textContent).toContain('VER-2026-101');

    await harness.navigateByUrl('/admin/notifications');
    expect(harness.routeNativeElement?.textContent).toContain('Notifications & Announcements');
    expect(harness.routeNativeElement?.textContent).toContain('Platform Inbox');

    await harness.navigateByUrl('/admin/audit');
    expect(harness.routeNativeElement?.textContent).toContain('Platform Audit & Governance Log');
    expect(harness.routeNativeElement?.textContent).toContain('AUD-901');

    await harness.navigateByUrl('/admin/settings');
    expect(harness.routeNativeElement?.textContent).toContain('Platform Configuration & Settings');
    expect(harness.routeNativeElement?.textContent).toContain('Notification Templates');

    await harness.navigateByUrl('/admin/settings?section=profile');
    expect(harness.routeNativeElement?.textContent).toContain('Personal Information');
    expect(harness.routeNativeElement?.textContent).toContain('admin@buildzync.lk');
  });

  it('blocks unauthenticated requests to M7-09 routes (/admin/notifications, /admin/audit, /admin/settings)', async () => {
    setupTestBed();
    const harness = await RouterTestingHarness.create();

    await harness.navigateByUrl('/admin/notifications');
    expect(harness.routeNativeElement?.textContent).toContain('Platform Admin Sign In');

    await harness.navigateByUrl('/admin/audit');
    expect(harness.routeNativeElement?.textContent).toContain('Platform Admin Sign In');

    await harness.navigateByUrl('/admin/settings');
    expect(harness.routeNativeElement?.textContent).toContain('Platform Admin Sign In');
  });
});
