import { Injectable, inject, isDevMode } from '@angular/core';
import { Observable, catchError, forkJoin, map, of, throwError } from 'rxjs';
import { ADMIN_ALLOW_MOCK_ADAPTERS } from './mock-admin-governance.adapter';
import { DashboardPeriod } from '../app/core/models/admin-governance.model';
import { ApiProblemError } from '../app/core/models/problem-details.model';
import { ADMIN_GOVERNANCE_GATEWAY } from '../app/core/ports/admin-governance.port';
import { PROJECTS_REPOSITORY } from '../app/features/projects/domain/projects.repository';
import { USERS_REPOSITORY } from '../app/features/users/domain/users.repository';
import { VERIFICATION_REPOSITORY } from '../app/features/verification/domain/verification.repository';
import {
  AdminDashboardAnalytics,
  DashboardRegistrationPoint,
  DashboardRoleSegment,
  PENDING_VERIFICATION_STATES,
} from '../app/features/dashboard/domain/dashboard.models';
import { DashboardRepository } from '../app/features/dashboard/domain/dashboard.repository';

export function canExecuteMockDashboard(devMode: boolean, allowMocksToken: boolean): boolean {
  return devMode && allowMocksToken;
}

const REFERENCE_END_UTC_MS = Date.UTC(2026, 10, 22, 23, 59, 59); // 2026-11-22

/**
 * Coherent Development Dashboard Repository (M7-08 / ADM-SCR-003).
 * Computes totals directly from UsersRepository, ProjectsRepository, and VerificationRepository (M7-07)
 * so Dashboard KPIs and charts stay aligned with Directory, Registry, and Verification Queue.
 * Fails closed whenever `!isDevMode()` or `!ADMIN_ALLOW_MOCK_ADAPTERS`.
 */
@Injectable()
export class MockDashboardRepository implements DashboardRepository {
  private readonly allowMocks = inject(ADMIN_ALLOW_MOCK_ADAPTERS);
  private readonly usersRepo = inject(USERS_REPOSITORY, { optional: true });
  private readonly projectsRepo = inject(PROJECTS_REPOSITORY, { optional: true });
  private readonly verificationRepo = inject(VERIFICATION_REPOSITORY, { optional: true });
  private readonly legacyGateway = inject(ADMIN_GOVERNANCE_GATEWAY, { optional: true });

  getAnalytics(period: DashboardPeriod): Observable<AdminDashboardAnalytics> {
    if (!canExecuteMockDashboard(isDevMode(), this.allowMocks)) {
      return throwError(
        () =>
          new ApiProblemError({
            type: 'https://buildzync.example/problems/forbidden',
            title: 'Mock dashboard disabled',
            status: 403,
            detail: 'Development dashboard fixtures cannot execute in production builds.',
            errorCode: 'MOCK_GOVERNANCE_DISABLED',
          }),
      );
    }

    const users$ = this.usersRepo
      ? this.usersRepo.queryUsers({
          search: '',
          roleFilter: 'ALL',
          stateFilter: 'ALL',
          sortBy: 'registeredAtDesc',
          page: 1,
          pageSize: 200,
        })
      : of(null);

    const projects$ = this.projectsRepo
      ? this.projectsRepo.queryProjects({
          search: '',
          lifecycleStatus: 'ALL',
          district: 'ALL',
          page: 1,
          pageSize: 200,
        })
      : of(null);

    const verification$ = this.verificationRepo
      ? this.verificationRepo.listCases().pipe(
          map((cases) => ({
            source: 'verification-repository' as const,
            pendingCount: cases.filter((c) => PENDING_VERIFICATION_STATES.has(c.verificationState))
              .length,
          })),
        )
      : this.legacyGateway
        ? this.legacyGateway.getDashboardSummary(period).pipe(
            map((summary) => ({
              source: 'gateway-summary' as const,
              pendingCount: summary.pendingVerificationCount,
            })),
            catchError(() =>
              of({ source: 'gateway-summary' as const, pendingCount: 0 }),
            ),
          )
        : of({ source: 'gateway-summary' as const, pendingCount: 0 });

    return forkJoin({
      usersRes: users$,
      projectsRes: projects$,
      verification: verification$,
    }).pipe(
      map(({ usersRes, projectsRes, verification }) => {
        const allUsers = usersRes?.pageResult.items ?? [];
        const allProjects = projectsRes?.pageResult.items ?? [];

        const windowDays = period === '30d' ? 30 : period === '90d' ? 90 : null;
        const cutoffMs =
          windowDays !== null ? REFERENCE_END_UTC_MS - windowDays * 86_400_000 : null;

        const scopedUsers =
          cutoffMs === null
            ? allUsers
            : allUsers.filter((u) => Date.parse(u.registeredAtUtc) >= cutoffMs);

        const scopedProjects =
          cutoffMs === null
            ? allProjects
            : allProjects.filter((p) => Date.parse(p.createdAtUtc) >= cutoffMs);

        const owners = scopedUsers.filter((u) => u.category === 'ProjectOwner').length;
        const contractors = scopedUsers.filter((u) => u.category === 'ContractorPM').length;
        const staff = scopedUsers.filter((u) => u.category === 'SiteSupervisor').length;
        const total = owners + contractors + staff;

        const roleDistribution: readonly DashboardRoleSegment[] =
          total === 0
            ? []
            : [
                {
                  categoryKey: 'ProjectOwner',
                  roleLabel: 'Project Owners',
                  count: owners,
                  percentage: Math.round((owners / total) * 100),
                  colorHex: '#FF7A00',
                },
                {
                  categoryKey: 'ContractorPM',
                  roleLabel: 'Main Contractors',
                  count: contractors,
                  percentage: Math.round((contractors / total) * 100),
                  colorHex: '#00A8FF',
                },
                {
                  categoryKey: 'SiteSupervisor',
                  roleLabel: 'Contractor Site Staff',
                  count: staff,
                  percentage: Math.max(
                    0,
                    100 - Math.round((owners / total) * 100) - Math.round((contractors / total) * 100),
                  ),
                  colorHex: '#8B5CF6',
                },
              ];

        const registrationTrends = this.buildMonthlyTrends(allUsers, period);

        const userGrowthPercent =
          windowDays === null
            ? null
            : this.computePeriodGrowth(allUsers.map((u) => u.registeredAtUtc), cutoffMs!);

        const projectGrowthPercent =
          windowDays === null
            ? null
            : this.computePeriodGrowth(allProjects.map((p) => p.createdAtUtc), cutoffMs!);

        return {
          period,
          totalNonAdminUsers: total,
          totalProjectsCount: scopedProjects.length,
          pendingVerificationCount: verification.pendingCount,
          unreadNotificationsCount: 3,
          userGrowthPercent,
          projectGrowthPercent,
          verificationSource: verification.source,
          registrationTrends,
          roleDistribution,
        };
      }),
    );
  }

  private buildMonthlyTrends(
    users: readonly { category: string; registeredAtUtc: string }[],
    period: DashboardPeriod,
  ): readonly DashboardRegistrationPoint[] {
    if (period === '30d') {
      const startMs = REFERENCE_END_UTC_MS - 30 * 86_400_000;
      const stepMs = (REFERENCE_END_UTC_MS - startMs) / 4;
      return [0, 1, 2, 3].map((idx) => {
        const winStart = startMs + idx * stepMs;
        const winEnd = idx === 3 ? REFERENCE_END_UTC_MS + 1 : startMs + (idx + 1) * stepMs;
        const inBucket = users.filter((u) => {
          const ts = Date.parse(u.registeredAtUtc);
          return ts >= winStart && ts < winEnd;
        });
        return {
          label: `Wk ${idx + 1}`,
          projectOwners: inBucket.filter((u) => u.category === 'ProjectOwner').length,
          mainContractors: inBucket.filter((u) => u.category === 'ContractorPM').length,
          contractorStaff: inBucket.filter((u) => u.category === 'SiteSupervisor').length,
        };
      });
    }

    const months =
      period === '90d'
        ? [
            { key: '2026-09', label: 'Sep' },
            { key: '2026-10', label: 'Oct' },
            { key: '2026-11', label: 'Nov' },
          ]
        : [
            { key: '2026-06', label: 'Jun' },
            { key: '2026-07', label: 'Jul' },
            { key: '2026-08', label: 'Aug' },
            { key: '2026-09', label: 'Sep' },
            { key: '2026-10', label: 'Oct' },
            { key: '2026-11', label: 'Nov' },
          ];

    return months.map((bucket) => {
      const inBucket = users.filter((u) => u.registeredAtUtc.startsWith(bucket.key));
      return {
        label: bucket.label,
        projectOwners: inBucket.filter((u) => u.category === 'ProjectOwner').length,
        mainContractors: inBucket.filter((u) => u.category === 'ContractorPM').length,
        contractorStaff: inBucket.filter((u) => u.category === 'SiteSupervisor').length,
      };
    });
  }

  private computePeriodGrowth(timestamps: readonly string[], cutoffMs: number): number | null {
    if (timestamps.length === 0) {
      return null;
    }
    const previousCount = timestamps.filter((ts) => Date.parse(ts) < cutoffMs).length;
    const inPeriodCount = timestamps.length - previousCount;
    if (previousCount === 0) {
      return inPeriodCount > 0 ? 100 : 0;
    }
    return Math.round((inPeriodCount / previousCount) * 100);
  }
}
