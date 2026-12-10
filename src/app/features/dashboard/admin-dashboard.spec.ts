import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { ADMIN_ALLOW_MOCK_ADAPTERS } from '../../../testing/mock-admin-governance.adapter';
import { ApiProblemError } from '../../core/models/problem-details.model';
import { ADMIN_GOVERNANCE_GATEWAY } from '../../core/ports/admin-governance.port';
import { MockProjectsRepository } from '../../../testing/mock-projects.repository';
import { PROJECTS_REPOSITORY } from '../projects/domain/projects.repository';
import { MockUsersRepository } from '../../../testing/mock-users.repository';
import { USERS_REPOSITORY } from '../users/domain/users.repository';
import { MockVerificationRepository } from '../../../testing/mock-verification.repository';
import { VERIFICATION_REPOSITORY } from '../verification/domain/verification.repository';
import { AdminDashboardComponent } from './admin-dashboard';
import { MockDashboardRepository } from '../../../testing/mock-dashboard.repository';
import { DASHBOARD_REPOSITORY, DashboardRepository } from './domain/dashboard.repository';

describe('AdminDashboardComponent (ADM-SCR-003 / M7-08)', () => {
  it('renders KPI metrics via ADMIN_GOVERNANCE_GATEWAY fallback and refreshes on period change', () => {
    const requestedPeriods: string[] = [];
    const mockGateway = {
      getDashboardSummary: (period: '30d' | '90d' | 'all') => {
        requestedPeriods.push(period);
        return of({
          period,
          totalNonAdminUsers: period === '30d' ? 48 : 96,
          totalProjectsCount: 18,
          pendingVerificationCount: 5,
          unreadNotificationsCount: 3,
          userGrowthPercent: 12,
          projectGrowthPercent: 15,
          roleDistribution: [
            { roleLabel: 'Project Owners', count: 24, percentage: 50, colorToken: 'var(--bz-orange)' },
          ],
        });
      },
      getUsers: () => of([]),
      getProjectsMetadata: () => of([]),
      getVerificationQueue: () => of([]),
      getAuditLogs: () => of([]),
    };

    TestBed.configureTestingModule({
      imports: [AdminDashboardComponent],
      providers: [provideRouter([]), { provide: ADMIN_GOVERNANCE_GATEWAY, useValue: mockGateway }],
    });

    const fixture = TestBed.createComponent(AdminDashboardComponent);
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('48');
    expect(fixture.nativeElement.textContent).toContain('Platform Dashboard');

    fixture.componentInstance.onPeriodChange('90d');
    fixture.detectChanges();

    expect(requestedPeriods).toEqual(['30d', '90d']);
    expect(fixture.nativeElement.textContent).toContain('96');
  });

  it('formats negative growth percentages cleanly without a plus prefix and applies negative styling', () => {
    const mockGateway = {
      getDashboardSummary: () =>
        of({
          period: '30d' as const,
          totalNonAdminUsers: 13,
          totalProjectsCount: 5,
          pendingVerificationCount: 1,
          unreadNotificationsCount: 3,
          userGrowthPercent: 550,
          projectGrowthPercent: -29,
          roleDistribution: [],
        }),
      getUsers: () => of([]),
      getProjectsMetadata: () => of([]),
      getVerificationQueue: () => of([]),
      getAuditLogs: () => of([]),
    };

    TestBed.configureTestingModule({
      imports: [AdminDashboardComponent],
      providers: [provideRouter([]), { provide: ADMIN_GOVERNANCE_GATEWAY, useValue: mockGateway }],
    });

    const fixture = TestBed.createComponent(AdminDashboardComponent);
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('+550%');
    expect(fixture.nativeElement.textContent).toContain('-29%');
    expect(fixture.nativeElement.textContent).not.toContain('+-29%');
    expect(fixture.nativeElement.querySelector('.ap-kpi-growth.is-negative')).toBeTruthy();
  });

  it('renders coherent KPIs, SVG registration trend chart, SVG donut percentages, and deep links with M7-08 repositories', () => {
    TestBed.configureTestingModule({
      imports: [AdminDashboardComponent],
      providers: [
        provideRouter([]),
        MockVerificationRepository,
        MockUsersRepository,
        MockProjectsRepository,
        MockDashboardRepository,
        { provide: ADMIN_ALLOW_MOCK_ADAPTERS, useValue: true },
        { provide: VERIFICATION_REPOSITORY, useExisting: MockVerificationRepository },
        { provide: USERS_REPOSITORY, useExisting: MockUsersRepository },
        { provide: PROJECTS_REPOSITORY, useExisting: MockProjectsRepository },
        { provide: DASHBOARD_REPOSITORY, useExisting: MockDashboardRepository },
      ],
    });

    const fixture = TestBed.createComponent(AdminDashboardComponent);
    fixture.detectChanges();

    // Switch to All Time -> verifies all 12 users, 9 projects, 4 pending verifications
    fixture.componentInstance.onPeriodChange('all');
    fixture.detectChanges();

    const text = fixture.nativeElement.textContent as string;
    expect(text).toContain('Total Users');
    expect(text).toContain('12');
    expect(text).toContain('9');
    expect(text).toContain('4');
    expect(text).toContain('Account Registrations');
    expect(text).toContain('User Distribution');

    // SVG trend curves & donut segments rendered with keyboard focus on both Owner and Contractor nodes
    const lineSvg = fixture.nativeElement.querySelector('.adm-line-svg');
    const donutSvg = fixture.nativeElement.querySelector('.adm-donut-svg');
    expect(lineSvg).toBeTruthy();
    expect(donutSvg).toBeTruthy();
    const chartNodes = lineSvg.querySelectorAll('circle[tabindex="0"]');
    expect(chartNodes.length).toBeGreaterThanOrEqual(2);
    expect(fixture.nativeElement.querySelectorAll('.adm-donut-legend .adm-leg-row')).toHaveLength(2);

    // Three KPI card deep links route to /admin/users, /admin/projects, /admin/verification
    const links = Array.from(
      fixture.nativeElement.querySelectorAll('app-kpi-card a'),
    ) as HTMLAnchorElement[];
    const hrefs = links.map((a) => a.getAttribute('href'));
    expect(hrefs).toEqual(['/admin/users', '/admin/projects', '/admin/verification']);
  });

  it('renders clean empty chart states when trend and distribution series are empty', () => {
    const emptyRepo: DashboardRepository = {
      getAnalytics: (period) =>
        of({
          period,
          totalNonAdminUsers: 0,
          totalProjectsCount: 0,
          pendingVerificationCount: 0,
          unreadNotificationsCount: 0,
          userGrowthPercent: null,
          projectGrowthPercent: null,
          verificationSource: 'verification-repository',
          registrationTrends: [],
          roleDistribution: [],
        }),
    };

    TestBed.configureTestingModule({
      imports: [AdminDashboardComponent],
      providers: [provideRouter([]), { provide: DASHBOARD_REPOSITORY, useValue: emptyRepo }],
    });

    const fixture = TestBed.createComponent(AdminDashboardComponent);
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain(
      'No registration trend series available for this reporting window.',
    );
    expect(fixture.nativeElement.textContent).toContain(
      'No user category distribution rows available for this timeframe.',
    );
  });

  it('displays ProblemDetails error state when dashboard request fails (403) and retries on click', () => {
    let attempts = 0;
    const retryRepo: DashboardRepository = {
      getAnalytics: (period) => {
        attempts += 1;
        if (attempts === 1) {
          return throwError(
            () =>
              new ApiProblemError({
                type: 'https://buildzync.example/problems/forbidden',
                title: 'Access denied',
                status: 403,
                detail: 'Verified Admin MFA session required.',
              }),
          );
        }
        return of({
          period,
          totalNonAdminUsers: 72,
          totalProjectsCount: 21,
          pendingVerificationCount: 4,
          unreadNotificationsCount: 2,
          userGrowthPercent: 10,
          projectGrowthPercent: 6,
          verificationSource: 'verification-repository',
          registrationTrends: [
            { label: 'Nov', projectOwners: 4, mainContractors: 2, contractorStaff: 1 },
          ],
          roleDistribution: [],
        });
      },
    };

    TestBed.configureTestingModule({
      imports: [AdminDashboardComponent],
      providers: [provideRouter([]), { provide: DASHBOARD_REPOSITORY, useValue: retryRepo }],
    });

    const fixture = TestBed.createComponent(AdminDashboardComponent);
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('Verified Admin MFA session required.');
    const retryBtn = fixture.nativeElement.querySelector(
      'app-empty-state button',
    ) as HTMLButtonElement;
    retryBtn.click();
    fixture.detectChanges();

    expect(attempts).toBe(2);
    expect(fixture.nativeElement.textContent).toContain('72');
  });
});
