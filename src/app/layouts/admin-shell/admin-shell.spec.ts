import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { of } from 'rxjs';
import { ADMIN_AUTH_GATEWAY } from '../../core/ports/admin-auth.port';
import { ADMIN_GOVERNANCE_GATEWAY } from '../../core/ports/admin-governance.port';
import { AdminSessionService } from '../../core/services/admin-session.service';
import { AdminShellComponent } from './admin-shell';

describe('AdminShellComponent', () => {
  const futureUtc = () => new Date(Date.now() + 3600_000).toISOString();

  const mockAuthGateway = {
    signIn: () => of({ challengeId: 'c1', expiresAtUtc: futureUtc(), maskedEmail: 'a***@buildzync.lk' }),
    verifyMfa: () =>
      of({
        userId: 'u1',
        email: 'admin@buildzync.lk',
        fullName: 'A. Perera',
        role: 'PlatformAdmin' as const,
        mfaVerified: true,
        tokenVersion: 1,
        expiresAtUtc: futureUtc(),
      }),
    resendMfaChallenge: () => of({ challengeId: 'c2', expiresAtUtc: futureUtc(), maskedEmail: 'a***@buildzync.lk' }),
    refreshSession: () =>
      of({
        userId: 'u1',
        email: 'admin@buildzync.lk',
        fullName: 'A. Perera',
        role: 'PlatformAdmin' as const,
        mfaVerified: true,
        tokenVersion: 1,
        expiresAtUtc: futureUtc(),
      }),
    startRecovery: () => of(void 0),
    verifyRecovery: () => of(void 0),
    completeRecovery: () => of(void 0),
    signOut: () => of(void 0),
  };

  const mockGovernanceGateway = {
    getDashboardSummary: () =>
      of({
        period: '30d' as const,
        totalNonAdminUsers: 12,
        totalProjectsCount: 4,
        pendingVerificationCount: 7,
        unreadNotificationsCount: 2,
        userGrowthPercent: 10,
        projectGrowthPercent: 5,
        roleDistribution: [],
      }),
    getUsers: () => of([]),
    getProjectsMetadata: () => of([]),
    getVerificationQueue: () => of([]),
    getAuditLogs: () => of([]),
  };

  it('renders 7 Admin navigation links and pending verification badge', () => {
    TestBed.configureTestingModule({
      imports: [AdminShellComponent],
      providers: [
        provideRouter([]),
        { provide: ADMIN_AUTH_GATEWAY, useValue: mockAuthGateway },
        { provide: ADMIN_GOVERNANCE_GATEWAY, useValue: mockGovernanceGateway },
      ],
    });

    const fixture = TestBed.createComponent(AdminShellComponent);
    fixture.detectChanges();

    const links = fixture.nativeElement.querySelectorAll('nav.adm-nav a.adm-link');
    expect(links.length).toBe(7);
    expect(fixture.nativeElement.textContent).toContain('7');
  });

  it('clears session and navigates to /admin/auth on sign-out confirmation', () => {
    TestBed.configureTestingModule({
      imports: [AdminShellComponent],
      providers: [
        provideRouter([]),
        { provide: ADMIN_AUTH_GATEWAY, useValue: mockAuthGateway },
        { provide: ADMIN_GOVERNANCE_GATEWAY, useValue: mockGovernanceGateway },
      ],
    });

    const sessionService = TestBed.inject(AdminSessionService);
    const router = TestBed.inject(Router);
    let navigatedTarget: unknown = null;
    router.navigate = ((commands: unknown) => {
      navigatedTarget = commands;
      return Promise.resolve(true);
    }) as typeof router.navigate;

    sessionService.setSession({
      userId: 'u1',
      email: 'admin@buildzync.lk',
      fullName: 'A. Perera',
      role: 'PlatformAdmin',
      mfaVerified: true,
      tokenVersion: 1,
      expiresAtUtc: futureUtc(),
    });

    const fixture = TestBed.createComponent(AdminShellComponent);
    fixture.detectChanges();
    fixture.componentInstance.confirmSignOut();

    expect(sessionService.hasPrivilegedAccess()).toBe(false);
    expect(navigatedTarget).toEqual(['/admin/auth']);
  });

  it('bootstraps CSRF token and passes it to signOut when gateway supports bootstrapCsrf', () => {
    let signOutCsrfArg: string | undefined;
    const csrfAuthGateway = {
      ...mockAuthGateway,
      bootstrapCsrf: () => of({ csrfToken: 'shell-csrf-1' }),
      signOut: (csrfToken?: string) => {
        signOutCsrfArg = csrfToken;
        return of(void 0);
      },
    };

    TestBed.configureTestingModule({
      imports: [AdminShellComponent],
      providers: [
        provideRouter([]),
        { provide: ADMIN_AUTH_GATEWAY, useValue: csrfAuthGateway },
        { provide: ADMIN_GOVERNANCE_GATEWAY, useValue: mockGovernanceGateway },
      ],
    });

    const sessionService = TestBed.inject(AdminSessionService);
    const router = TestBed.inject(Router);
    router.navigate = (() => Promise.resolve(true)) as typeof router.navigate;
    sessionService.setSession({
      userId: 'u1',
      email: 'admin@buildzync.lk',
      fullName: 'A. Perera',
      role: 'PlatformAdmin',
      mfaVerified: true,
      tokenVersion: 1,
      expiresAtUtc: futureUtc(),
    });

    const fixture = TestBed.createComponent(AdminShellComponent);
    fixture.detectChanges();
    fixture.componentInstance.confirmSignOut();

    expect(signOutCsrfArg).toBe('shell-csrf-1');
    expect(sessionService.hasPrivilegedAccess()).toBe(false);
  });
});
