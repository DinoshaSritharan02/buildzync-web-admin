import { InjectionToken } from '@angular/core';
import { Observable } from 'rxjs';
import { DashboardPeriod } from '../../../core/models/admin-governance.model';
import { AdminDashboardAnalytics } from './dashboard.models';

export interface DashboardRepository {
  getAnalytics(period: DashboardPeriod): Observable<AdminDashboardAnalytics>;
}

export const DASHBOARD_REPOSITORY = new InjectionToken<DashboardRepository>('DASHBOARD_REPOSITORY');
