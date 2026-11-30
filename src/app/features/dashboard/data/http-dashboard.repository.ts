import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { ADMIN_API_ENDPOINTS } from '../../../core/config/api-endpoints';
import { AdminDashboardSummary, DashboardPeriod } from '../../../core/models/admin-governance.model';
import { AdminDashboardAnalytics } from '../domain/dashboard.models';
import { DashboardRepository } from '../domain/dashboard.repository';

interface ProvisionalDashboardApiResponse extends AdminDashboardSummary {
  readonly registrationTrends?: AdminDashboardAnalytics['registrationTrends'];
  readonly userGrowthPercent: number;
  readonly projectGrowthPercent: number;
  readonly verificationSource?: string;
}

/**
 * Production HTTP Dashboard repository connected to `/v1/admin/dashboard`.
 */
@Injectable()
export class HttpDashboardRepository implements DashboardRepository {
  private readonly http = inject(HttpClient);

  getAnalytics(period: DashboardPeriod): Observable<AdminDashboardAnalytics> {
    const params = new HttpParams().set('period', period);
    return this.http
      .get<ProvisionalDashboardApiResponse>(ADMIN_API_ENDPOINTS.governance.dashboard, { params })
      .pipe(
        map((res) => ({
          period: res.period ?? period,
          totalNonAdminUsers: res.totalNonAdminUsers,
          totalProjectsCount: res.totalProjectsCount,
          pendingVerificationCount: res.pendingVerificationCount,
          unreadNotificationsCount: res.unreadNotificationsCount ?? 0,
          userGrowthPercent:
            period === 'all' ? null : (res.userGrowthPercent ?? null),
          projectGrowthPercent:
            period === 'all' ? null : (res.projectGrowthPercent ?? null),
          verificationSource:
            res.verificationSource === 'verification-repository'
              ? 'verification-repository'
              : ('gateway-summary' as const),
          registrationTrends: res.registrationTrends ?? [],
          roleDistribution: (res.roleDistribution ?? []).map((item, idx) => {
            const rawItem = item as unknown as Record<string, unknown>;
            const rawCat = rawItem['categoryKey'];
            const categoryKey =
              rawCat === 'ProjectOwner' || rawCat === 'ContractorPM' || rawCat === 'SiteSupervisor'
                ? rawCat
                : idx === 0
                  ? 'ProjectOwner'
                  : idx === 1
                    ? 'ContractorPM'
                    : 'SiteSupervisor';
            const rawHex = rawItem['colorHex'];
            const colorHex =
              typeof rawHex === 'string' && rawHex.startsWith('#')
                ? rawHex
                : item.colorToken === 'var(--bz-orange)' || idx === 0
                  ? '#FF7A00'
                  : item.colorToken === 'var(--bz-blue)' || idx === 1
                    ? '#00A8FF'
                    : '#8B5CF6';
            return {
              categoryKey,
              roleLabel: item.roleLabel,
              count: item.count,
              percentage: item.percentage,
              colorHex,
            };
          }),
        })),
      );
  }
}
