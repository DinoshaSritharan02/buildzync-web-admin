import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { ApiProblemError } from '../../core/models/problem-details.model';
import { ADMIN_GOVERNANCE_GATEWAY } from '../../core/ports/admin-governance.port';
import { AdminDashboardComponent } from './admin-dashboard';

describe('AdminDashboardComponent', () => {
  it('renders KPI metrics and refreshes when reporting period changes', () => {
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
    expect(fixture.nativeElement.textContent).toContain('Metadata-Only Governance Projection');

    fixture.componentInstance.onPeriodChange('90d');
    fixture.detectChanges();

    expect(requestedPeriods).toEqual(['30d', '90d']);
    expect(fixture.nativeElement.textContent).toContain('96');
  });

  it('displays ProblemDetails error state when dashboard request fails', () => {
    const failingGateway = {
      getDashboardSummary: () =>
        throwError(
          () =>
            new ApiProblemError({
              type: 'https://buildzync.example/problems/forbidden',
              title: 'Access denied',
              status: 403,
              detail: 'Verified Admin MFA session required.',
            }),
        ),
      getUsers: () => of([]),
      getProjectsMetadata: () => of([]),
      getVerificationQueue: () => of([]),
      getAuditLogs: () => of([]),
    };

    TestBed.configureTestingModule({
      imports: [AdminDashboardComponent],
      providers: [provideRouter([]), { provide: ADMIN_GOVERNANCE_GATEWAY, useValue: failingGateway }],
    });

    const fixture = TestBed.createComponent(AdminDashboardComponent);
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('Verified Admin MFA session required.');
  });

  it('retries loading dashboard metrics when clicking Retry after an error', () => {
    let attempts = 0;
    const retryGateway = {
      getDashboardSummary: () => {
        attempts += 1;
        if (attempts === 1) {
          return throwError(
            () =>
              new ApiProblemError({
                type: 'https://buildzync.example/problems/server-error',
                title: 'Server error',
                status: 500,
                detail: 'Temporary governance outage.',
              }),
          );
        }
        return of({
          period: '30d' as const,
          totalNonAdminUsers: 72,
          totalProjectsCount: 21,
          pendingVerificationCount: 4,
          unreadNotificationsCount: 2,
          userGrowthPercent: 10,
          projectGrowthPercent: 6,
          roleDistribution: [],
        });
      },
      getUsers: () => of([]),
      getProjectsMetadata: () => of([]),
      getVerificationQueue: () => of([]),
      getAuditLogs: () => of([]),
    };

    TestBed.configureTestingModule({
      imports: [AdminDashboardComponent],
      providers: [provideRouter([]), { provide: ADMIN_GOVERNANCE_GATEWAY, useValue: retryGateway }],
    });

    const fixture = TestBed.createComponent(AdminDashboardComponent);
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('Temporary governance outage.');
    const retryBtn = fixture.nativeElement.querySelector(
      'app-empty-state button',
    ) as HTMLButtonElement;
    expect(retryBtn).toBeTruthy();

    retryBtn.click();
    fixture.detectChanges();

    expect(attempts).toBe(2);
    expect(fixture.nativeElement.textContent).toContain('72');
  });
});
