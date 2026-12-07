import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { ADMIN_API_ENDPOINTS } from '../../../core/config/api-endpoints';
import {
  AdminProjectDetail,
  AdminProjectHoldRequest,
  AdminProjectsQuery,
  AdminProjectsQueryResponse,
} from '../domain/projects.models';
import { ProjectsRepository } from '../domain/projects.repository';

/**
 * Provisional HTTP repository for ADM-SCR-005 (Projects Oversight — Metadata Only).
 * Enforces GAP-ADM-03 & GAP-ADM-13 pending Dev2 M7-04 freeze:
 * requests metadata-only server projections with bounded lifecycle/district/safe-search filters.
 */
@Injectable()
export class HttpProjectsRepository implements ProjectsRepository {
  private readonly http = inject(HttpClient);

  queryProjects(query: AdminProjectsQuery): Observable<AdminProjectsQueryResponse> {
    let params = new HttpParams()
      .set('page', String(query.page))
      .set('pageSize', String(query.pageSize));

    if (query.lifecycleStatus !== 'ALL') {
      params = params.set('status', query.lifecycleStatus);
    }
    if (query.district !== 'ALL') {
      params = params.set('district', query.district);
    }
    if (query.search.trim()) {
      params = params.set('search', query.search.trim());
    }

    return this.http.get<AdminProjectsQueryResponse>(ADMIN_API_ENDPOINTS.governance.projects, {
      params,
    });
  }

  getProjectDetail(projectId: string): Observable<AdminProjectDetail> {
    return this.http.get<AdminProjectDetail>(
      ADMIN_API_ENDPOINTS.governance.projectById(projectId),
    );
  }

  holdProject(
    projectId: string,
    request: AdminProjectHoldRequest,
  ): Observable<AdminProjectDetail> {
    return this.http.post<AdminProjectDetail>(
      ADMIN_API_ENDPOINTS.governance.holdProject(projectId),
      request,
    );
  }

  resumeProject(
    projectId: string,
    request: AdminProjectHoldRequest,
  ): Observable<AdminProjectDetail> {
    return this.http.post<AdminProjectDetail>(
      ADMIN_API_ENDPOINTS.governance.resumeProject(projectId),
      request,
    );
  }
}
