import { InjectionToken } from '@angular/core';
import { Observable } from 'rxjs';
import {
  AdminDashboardSummary,
  AdminProjectMetadata,
  AdminUserSummary,
  AuditLogSummary,
  DashboardPeriod,
  VerificationQueueSummary,
} from '../models/admin-governance.model';

export interface AdminGovernanceGateway {
  getDashboardSummary(period: DashboardPeriod): Observable<AdminDashboardSummary>;
  getUsers(): Observable<readonly AdminUserSummary[]>;
  getProjectsMetadata(): Observable<readonly AdminProjectMetadata[]>;
  getVerificationQueue(): Observable<readonly VerificationQueueSummary[]>;
  getAuditLogs(): Observable<readonly AuditLogSummary[]>;
}

export const ADMIN_GOVERNANCE_GATEWAY = new InjectionToken<AdminGovernanceGateway>(
  'ADMIN_GOVERNANCE_GATEWAY',
);
