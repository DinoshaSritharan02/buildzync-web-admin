import { HttpClient, HttpHeaders, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { ADMIN_API_ENDPOINTS } from '../../../core/config/api-endpoints';
import {
  AdminDirectoryUserDetail,
  AdminReactivateUserRequest,
  AdminSuspendUserRequest,
  AdminUsersQuery,
  AdminUsersQueryResponse,
} from '../domain/users.models';
import { UsersRepository } from '../domain/users.repository';

/**
 * Provisional HTTP repository for ADM-SCR-004 (Users & Organisations Directory).
 * Pending Dev2 M7-03 freeze: paginated list envelope schema, search/sort query contracts,
 * `If-Match` concurrency header requirement, and `GAP-ADM-02` audited CSV export endpoint.
 */
@Injectable()
export class HttpUsersRepository implements UsersRepository {
  private readonly http = inject(HttpClient);

  queryUsers(query: AdminUsersQuery): Observable<AdminUsersQueryResponse> {
    let params = new HttpParams()
      .set('page', String(query.page))
      .set('pageSize', String(query.pageSize))
      .set('sortBy', query.sortBy);

    if (query.search.trim()) {
      params = params.set('search', query.search.trim());
    }
    if (query.roleFilter !== 'ALL') {
      const apiRole = query.roleFilter === 'STAFF' ? 'SiteSupervisor' : query.roleFilter;
      params = params.set('role', apiRole);
    }
    if (query.stateFilter !== 'ALL') {
      params = params.set('state', query.stateFilter);
    }

    return this.http.get<AdminUsersQueryResponse>(ADMIN_API_ENDPOINTS.governance.users, {
      params,
    });
  }

  getUserDetail(userId: string): Observable<AdminDirectoryUserDetail> {
    return this.http.get<AdminDirectoryUserDetail>(
      ADMIN_API_ENDPOINTS.governance.userById(userId),
    );
  }

  suspendUser(request: AdminSuspendUserRequest): Observable<AdminDirectoryUserDetail> {
    const headers = new HttpHeaders({
      'If-Match': `"${request.expectedRowVersion}"`,
    });
    return this.http.post<AdminDirectoryUserDetail>(
      ADMIN_API_ENDPOINTS.governance.restrictUser(request.targetUserId),
      {
        action: 'Suspend',
        policyRef: request.policyRef,
        reason: request.reason,
        expectedRowVersion: request.expectedRowVersion,
      },
      { headers },
    );
  }

  reactivateUser(request: AdminReactivateUserRequest): Observable<AdminDirectoryUserDetail> {
    const headers = new HttpHeaders({
      'If-Match': `"${request.expectedRowVersion}"`,
    });
    return this.http.post<AdminDirectoryUserDetail>(
      ADMIN_API_ENDPOINTS.governance.reactivateUser(request.targetUserId),
      {
        reason: request.reason,
        expectedRowVersion: request.expectedRowVersion,
      },
      { headers },
    );
  }

  setLandingVisibility(
    organisationId: string,
    featured: boolean,
  ): Observable<{ orgId: string; featuredOnLanding: boolean }> {
    return this.http.post<{ orgId: string; featuredOnLanding: boolean }>(
      ADMIN_API_ENDPOINTS.governance.organisationLandingVisibility(organisationId),
      { featured },
    );
  }
}
