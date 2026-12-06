import { InjectionToken } from '@angular/core';
import { Observable } from 'rxjs';
import {
  AdminDirectoryUserDetail,
  AdminReactivateUserRequest,
  AdminSuspendUserRequest,
  AdminUsersQuery,
  AdminUsersQueryResponse,
} from './users.models';

export interface UsersRepository {
  queryUsers(query: AdminUsersQuery): Observable<AdminUsersQueryResponse>;
  getUserDetail(userId: string): Observable<AdminDirectoryUserDetail>;
  suspendUser(request: AdminSuspendUserRequest): Observable<AdminDirectoryUserDetail>;
  reactivateUser(request: AdminReactivateUserRequest): Observable<AdminDirectoryUserDetail>;
  setLandingVisibility?(
    organisationId: string,
    featured: boolean,
  ): Observable<{ orgId: string; featuredOnLanding: boolean }>;
}

export const USERS_REPOSITORY = new InjectionToken<UsersRepository>('USERS_REPOSITORY');
