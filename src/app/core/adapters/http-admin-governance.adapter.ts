import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { ADMIN_API_ENDPOINTS } from '../config/api-endpoints';
import {
  AdminDashboardSummary,
  AdminProjectMetadata,
  AdminUserSummary,
  AuditLogSummary,
  DashboardPeriod,
  VerificationQueueSummary,
} from '../models/admin-governance.model';
import { AdminGovernanceGateway } from '../ports/admin-governance.port';

@Injectable()
export class HttpAdminGovernanceAdapter implements AdminGovernanceGateway {
  private readonly http = inject(HttpClient);

  /**
   * Provisional contract (GAP-ADM-01 P1): `period` query enum (`30d` | `90d` | `all`)
   * awaits Dev2 backend DTO and route contract freeze before live integration.
   */
  getDashboardSummary(period: DashboardPeriod): Observable<AdminDashboardSummary> {
    const params = new HttpParams().set('period', period);
    return this.http.get<AdminDashboardSummary>(ADMIN_API_ENDPOINTS.governance.dashboard, {
      params,
    });
  }

  getUsers(): Observable<readonly AdminUserSummary[]> {
    return this.http.get<readonly AdminUserSummary[]>(ADMIN_API_ENDPOINTS.governance.users);
  }

  getProjectsMetadata(): Observable<readonly AdminProjectMetadata[]> {
    return this.http.get<readonly AdminProjectMetadata[]>(ADMIN_API_ENDPOINTS.governance.projects);
  }

  /**
   * Provisional contract (GAP-ADM-04/05/06): uses `/v1/admin/verification-submissions` anchor;
   * reconcile with `/v1/admin/verification-queue` (`api_contract_index.md` §3) on Dev2 freeze.
   */
  getVerificationQueue(): Observable<readonly VerificationQueueSummary[]> {
    return this.http.get<readonly VerificationQueueSummary[]>(
      ADMIN_API_ENDPOINTS.governance.verificationSubmissions,
    );
  }

  getAuditLogs(): Observable<readonly AuditLogSummary[]> {
    return this.http.get<readonly AuditLogSummary[]>(ADMIN_API_ENDPOINTS.governance.auditLogs);
  }
}
