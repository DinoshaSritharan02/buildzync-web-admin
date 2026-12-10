import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { ADMIN_ALLOW_MOCK_ADAPTERS } from '../../../../testing/mock-admin-governance.adapter';
import { problemDetailsInterceptor } from '../../../core/interceptors/problem-details.interceptor';
import { MockProjectsRepository } from '../../../../testing/mock-projects.repository';
import { PROJECTS_REPOSITORY } from '../../projects/domain/projects.repository';
import { MockUsersRepository } from '../../../../testing/mock-users.repository';
import { USERS_REPOSITORY } from '../../users/domain/users.repository';
import { MockVerificationRepository } from '../../../../testing/mock-verification.repository';
import { VERIFICATION_REPOSITORY } from '../../verification/domain/verification.repository';
import { HttpDashboardRepository } from './http-dashboard.repository';
import { MockDashboardRepository, canExecuteMockDashboard } from '../../../../testing/mock-dashboard.repository';

describe('Dashboard Repositories (Mock Coherence & Provisional Http)', () => {
  it('enforces dual production fail-closed guard on MockDashboardRepository', async () => {
    expect(canExecuteMockDashboard(false, true)).toBe(false);
    expect(canExecuteMockDashboard(true, false)).toBe(false);
    expect(canExecuteMockDashboard(true, true)).toBe(true);

    TestBed.configureTestingModule({
      providers: [
        MockDashboardRepository,
        { provide: ADMIN_ALLOW_MOCK_ADAPTERS, useValue: false },
      ],
    });
    const repo = TestBed.inject(MockDashboardRepository);

    await expect(firstValueFrom(repo.getAnalytics('30d'))).rejects.toMatchObject({
      problem: { status: 403, errorCode: 'MOCK_GOVERNANCE_DISABLED' },
    });
  });

  it('derives consistent totals across Users, Projects, Verification, and period windows', async () => {
    TestBed.configureTestingModule({
      providers: [
        MockVerificationRepository,
        MockUsersRepository,
        MockProjectsRepository,
        MockDashboardRepository,
        { provide: ADMIN_ALLOW_MOCK_ADAPTERS, useValue: true },
        { provide: VERIFICATION_REPOSITORY, useExisting: MockVerificationRepository },
        { provide: USERS_REPOSITORY, useExisting: MockUsersRepository },
        { provide: PROJECTS_REPOSITORY, useExisting: MockProjectsRepository },
      ],
    });

    const dashRepo = TestBed.inject(MockDashboardRepository);
    const verRepo = TestBed.inject(MockVerificationRepository);

    const thirtyDays = await firstValueFrom(dashRepo.getAnalytics('30d'));
    const allTime = await firstValueFrom(dashRepo.getAnalytics('all'));

    // All-time total equals full 12 non-admin users & 9 projects & 4 open verification cases
    expect(allTime.totalNonAdminUsers).toBe(12);
    expect(allTime.totalProjectsCount).toBe(9);
    expect(allTime.pendingVerificationCount).toBe(4);
    expect(allTime.userGrowthPercent).toBeNull();
    expect(allTime.registrationTrends).toHaveLength(6);

    // 30d window scopes recent registrations (< allTime) with derived growth
    expect(thirtyDays.totalNonAdminUsers).toBeLessThan(allTime.totalNonAdminUsers);
    expect(thirtyDays.userGrowthPercent).not.toBeNull();
    expect(thirtyDays.registrationTrends).toHaveLength(4);

    const pctSum = allTime.roleDistribution.reduce((s, d) => s + d.percentage, 0);
    expect(pctSum).toBe(100);

    // Approving one verification case updates Dashboard Pending Verification count dynamically (4 -> 3)
    const cases = await firstValueFrom(verRepo.listCases());
    let case101 = cases.find((c) => c.id === 'VER-2026-101')!;
    for (const item of case101.checklist.filter((c) => !c.checked)) {
      case101 = await firstValueFrom(
        verRepo.updateChecklistItem({
          caseId: case101.id,
          code: item.code,
          checked: true,
          notes: 'Verified',
          expectedRowVersion: case101.rowVersion,
        }),
      );
    }
    await firstValueFrom(
      verRepo.submitDecision({
        caseId: case101.id,
        decision: 'Verified',
        reason: 'Approved for coherent dashboard check.',
        expectedRowVersion: case101.rowVersion,
        expiresAtUtc: '2028-01-01T23:59:59Z',
      }),
    );

    const updatedAnalytics = await firstValueFrom(dashRepo.getAnalytics('30d'));
    expect(updatedAnalytics.pendingVerificationCount).toBe(3);
  });

  it('sends period query parameter to provisional /v1/admin/dashboard endpoint via HttpDashboardRepository', async () => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([problemDetailsInterceptor])),
        provideHttpClientTesting(),
        HttpDashboardRepository,
      ],
    });
    const httpRepo = TestBed.inject(HttpDashboardRepository);
    const httpMock = TestBed.inject(HttpTestingController);

    const pending = firstValueFrom(httpRepo.getAnalytics('90d'));
    const req = httpMock.expectOne(
      (r) => r.url === '/v1/admin/dashboard' && r.params.get('period') === '90d',
    );
    expect(req.request.method).toBe('GET');
    req.flush({
      period: '90d',
      totalNonAdminUsers: 32,
      totalProjectsCount: 14,
      pendingVerificationCount: 5,
      unreadNotificationsCount: 2,
      userGrowthPercent: 18,
      projectGrowthPercent: 10,
      roleDistribution: [],
    });

    const analytics = await pending;
    expect(analytics.totalNonAdminUsers).toBe(32);
    httpMock.verify();
  });
});
