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
}

/**
 * Provisional HTTP Dashboard repository (GAP-ADM-01 P1 pending Dev2 M7-04 freeze).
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
          verificationSource: 'gateway-summary',
          registrationTrends: res.registrationTrends ?? [],
          roleDistribution: (res.roleDistribution ?? []).map((item, idx) => ({
            categoryKey:
              idx === 0
                ? 'ProjectOwner'
                : idx === 1
                  ? 'ContractorPM'
                  : 'SiteSupervisor',
            roleLabel: item.roleLabel,
            count: item.count,
            percentage: item.percentage,
            colorHex:
              item.colorToken === 'var(--bz-orange)'
                ? '#FF7A00'
                : item.colorToken === 'var(--bz-blue)'
                  ? '#00A8FF'
                  : '#8B5CF6',
          })),
        })),
      );
  }
}
