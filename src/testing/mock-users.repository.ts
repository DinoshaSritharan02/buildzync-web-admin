import { Injectable, inject, isDevMode } from '@angular/core';
import { Observable, of, throwError } from 'rxjs';
import { ADMIN_ALLOW_MOCK_ADAPTERS } from './mock-admin-governance.adapter';
import { paginateItems } from '../app/core/models/admin-pagination.model';
import { ApiProblemError } from '../app/core/models/problem-details.model';
import {
  AdminDirectoryUser,
  AdminDirectoryUserDetail,
  AdminOrganisationSummary,
  AdminReactivateUserRequest,
  AdminSuspendUserRequest,
  AdminUserRestrictionEvent,
  AdminUsersQuery,
  AdminUsersQueryResponse,
  validateReactivateRequest,
  validateSuspendRequest,
} from '../app/features/users/domain/users.models';
import { UsersRepository } from '../app/features/users/domain/users.repository';

export function canExecuteMockUsers(devMode: boolean, allowMocksToken: boolean): boolean {
  return devMode && allowMocksToken;
}

const SEED_ORGANISATIONS: readonly AdminOrganisationSummary[] = [
  {
    orgId: 'ORG-APEX-01',
    companyName: 'Apex Build Contractors (Pvt) Ltd',
    businessRegNo: 'PV-00184920',
    cidaGrade: 'C1',
    district: 'Colombo',
    verificationState: 'Pending Review',
    memberCount: 3,
  },
  {
    orgId: 'ORG-SUMMIT-02',
    companyName: 'Summit Build Studio (Pvt) Ltd',
    businessRegNo: 'PV-00293011',
    cidaGrade: 'C3',
    district: 'Gampaha',
    verificationState: 'Pending Review',
    memberCount: 2,
  },
  {
    orgId: 'ORG-GALLE-04',
    companyName: 'Southern Coast Builders (Pvt) Ltd',
    businessRegNo: 'PV-00142890',
    cidaGrade: 'C1',
    district: 'Galle',
    verificationState: 'Verified',
    memberCount: 2,
  },
  {
    orgId: 'ORG-NEG-07',
    companyName: 'LankaMetro MEP Solutions',
    businessRegNo: 'PV-00199304',
    cidaGrade: 'SP',
    district: 'Colombo',
    verificationState: 'Revoked',
    memberCount: 1,
  },
  {
    orgId: 'ORG-JAF-08',
    companyName: 'Northern Horizon Builders',
    businessRegNo: 'PV-00264109',
    cidaGrade: 'C2',
    district: 'Jaffna',
    verificationState: 'Appealed',
    memberCount: 1,
  },
];

function createInitialMockUsers(): AdminDirectoryUser[] {
  return [
    {
      userId: 'USR-OWN-101',
      displayName: 'Nimali Jayawardena',
      category: 'ProjectOwner',
      organisationId: null,
      organisationName: 'Independent Project Owner',
      organisationVerificationState: null,
      accountState: 'Active',
      registeredAtUtc: '2026-11-16T09:00:00Z',
      tokenVersion: 1,
      activeSessionCount: 1,
      rowVersion: 1,
      linkedProjects: [{ projectId: 'PRJ-2026-001', projectCode: 'BZ-2026-001', title: 'Nawala Two-Storey Residence' }],
    },
    {
      userId: 'USR-OWN-102',
      displayName: 'Rohan Wijesekera',
      category: 'ProjectOwner',
      organisationId: null,
      organisationName: 'Independent Project Owner',
      organisationVerificationState: null,
      accountState: 'Active',
      registeredAtUtc: '2026-10-28T11:20:00Z',
      tokenVersion: 2,
      activeSessionCount: 1,
      rowVersion: 2,
      linkedProjects: [{ projectId: 'PRJ-2026-002', projectCode: 'BZ-2026-002', title: 'Peradeniya Boutique Annex' }],
    },
    {
      userId: 'USR-OWN-103',
      displayName: 'Dilani Senanayake',
      category: 'ProjectOwner',
      organisationId: null,
      organisationName: 'Independent Project Owner',
      organisationVerificationState: null,
      accountState: 'Pending',
      registeredAtUtc: '2026-11-19T14:40:00Z',
      tokenVersion: 1,
      activeSessionCount: 0,
      rowVersion: 1,
      linkedProjects: [{ projectId: 'PRJ-2026-003', projectCode: 'BZ-2026-003', title: 'Kurunegala Logistics Warehouse' }],
    },
    {
      userId: 'USR-OWN-104',
      displayName: 'Mahesh Gunasekara',
      category: 'ProjectOwner',
      organisationId: null,
      organisationName: 'Independent Project Owner',
      organisationVerificationState: null,
      accountState: 'Active',
      registeredAtUtc: '2026-08-12T08:15:00Z',
      tokenVersion: 1,
      activeSessionCount: 1,
      rowVersion: 1,
      linkedProjects: [{ projectId: 'PRJ-2026-004', projectCode: 'BZ-2026-004', title: 'Galle Fort Heritage Pavilion' }],
    },
    {
      userId: 'USR-PM-201',
      displayName: 'Nimal Perera',
      category: 'ContractorPM',
      organisationId: 'ORG-APEX-01',
      organisationName: 'Apex Build Contractors (Pvt) Ltd',
      organisationVerificationState: 'Pending Review',
      accountState: 'Active',
      registeredAtUtc: '2026-11-12T08:30:00Z',
      tokenVersion: 2,
      activeSessionCount: 2,
      rowVersion: 3,
      linkedProjects: [
        { projectId: 'PRJ-2026-001', projectCode: 'BZ-2026-001', title: 'Nawala Two-Storey Residence' },
        { projectId: 'PRJ-2026-005', projectCode: 'BZ-2026-005', title: 'Battaramulla Civic Wing' },
      ],
    },
    {
      userId: 'USR-PM-202',
      displayName: 'Kamal Jayasuriya',
      category: 'ContractorPM',
      organisationId: 'ORG-SUMMIT-02',
      organisationName: 'Summit Build Studio (Pvt) Ltd',
      organisationVerificationState: 'Pending Review',
      accountState: 'Pending',
      registeredAtUtc: '2026-11-15T10:15:00Z',
      tokenVersion: 1,
      activeSessionCount: 0,
      rowVersion: 1,
      linkedProjects: [],
    },
    {
      userId: 'USR-PM-203',
      displayName: 'Harsha Fernando',
      category: 'ContractorPM',
      organisationId: 'ORG-GALLE-04',
      organisationName: 'Southern Coast Builders (Pvt) Ltd',
      organisationVerificationState: 'Verified',
      accountState: 'Active',
      registeredAtUtc: '2026-09-05T07:50:00Z',
      tokenVersion: 3,
      activeSessionCount: 1,
      rowVersion: 2,
      linkedProjects: [{ projectId: 'PRJ-2026-004', projectCode: 'BZ-2026-004', title: 'Galle Fort Heritage Pavilion' }],
    },
    {
      userId: 'USR-PM-204',
      displayName: 'Dilantha Peris',
      category: 'ContractorPM',
      organisationId: 'ORG-NEG-07',
      organisationName: 'LankaMetro MEP Solutions',
      organisationVerificationState: 'Revoked',
      accountState: 'Suspended',
      registeredAtUtc: '2026-07-18T12:00:00Z',
      tokenVersion: 5,
      activeSessionCount: 0,
      rowVersion: 4,
      linkedProjects: [{ projectId: 'PRJ-2026-006', projectCode: 'BZ-2026-006', title: 'Negombo Coastal Hub' }],
    },
    {
      userId: 'USR-PM-205',
      displayName: 'Kajanthan Nadarajah',
      category: 'ContractorPM',
      organisationId: 'ORG-JAF-08',
      organisationName: 'Northern Horizon Builders',
      organisationVerificationState: 'Appealed',
      accountState: 'Suspended',
      registeredAtUtc: '2026-10-03T06:45:00Z',
      tokenVersion: 4,
      activeSessionCount: 0,
      rowVersion: 3,
      linkedProjects: [{ projectId: 'PRJ-2026-007', projectCode: 'BZ-2026-007', title: 'Jaffna Cultural Annex' }],
    },
    {
      userId: 'USR-STF-301',
      displayName: 'Tharindu Bandara',
      category: 'SiteSupervisor',
      organisationId: 'ORG-APEX-01',
      organisationName: 'Apex Build Contractors (Pvt) Ltd',
      organisationVerificationState: 'Pending Review',
      accountState: 'Active',
      registeredAtUtc: '2026-11-14T16:10:00Z',
      tokenVersion: 1,
      activeSessionCount: 1,
      rowVersion: 1,
      linkedProjects: [{ projectId: 'PRJ-2026-001', projectCode: 'BZ-2026-001', title: 'Nawala Two-Storey Residence' }],
    },
    {
      userId: 'USR-STF-302',
      displayName: 'Chamara Ekanayake',
      category: 'SiteSupervisor',
      organisationId: 'ORG-GALLE-04',
      organisationName: 'Southern Coast Builders (Pvt) Ltd',
      organisationVerificationState: 'Verified',
      accountState: 'Active',
      registeredAtUtc: '2026-09-20T09:30:00Z',
      tokenVersion: 1,
      activeSessionCount: 1,
      rowVersion: 1,
      linkedProjects: [{ projectId: 'PRJ-2026-004', projectCode: 'BZ-2026-004', title: 'Galle Fort Heritage Pavilion' }],
    },
    {
      userId: 'USR-STF-303',
      displayName: 'Suresh Karunaratne',
      category: 'SiteSupervisor',
      organisationId: 'ORG-APEX-01',
      organisationName: 'Apex Build Contractors (Pvt) Ltd',
      organisationVerificationState: 'Pending Review',
      accountState: 'Deactivated',
      registeredAtUtc: '2026-06-11T10:00:00Z',
      tokenVersion: 2,
      activeSessionCount: 0,
      rowVersion: 2,
      linkedProjects: [],
    },
  ];
}

function createInitialRestrictions(): AdminUserRestrictionEvent[] {
  return [
    {
      id: 'RST-2026-01',
      targetUserId: 'USR-PM-204',
      action: 'Restrict',
      previousState: 'Active',
      newState: 'Suspended',
      policyRef: 'SEC-2026-004',
      reason: 'Suspended pending security investigation after repeated policy violations.',
      actingAdminName: 'Sanjaya Bandara (Fixture)',
      timestampUtc: '2026-11-04T11:30:00Z',
      isSyntheticDevRecord: true,
    },
    {
      id: 'RST-2026-02',
      targetUserId: 'USR-PM-205',
      action: 'Restrict',
      previousState: 'Active',
      newState: 'Suspended',
      policyRef: 'SEC-2026-009',
      reason: 'Suspended for unauthorized commercial document sharing.',
      actingAdminName: 'Sanjaya Bandara (Fixture)',
      timestampUtc: '2026-11-10T14:20:00Z',
      isSyntheticDevRecord: true,
    },
  ];
}

/**
 * Development/test-only Users & Organisations Repository (M7-08 / ADM-SCR-004).
 * Fails closed whenever `!isDevMode()` or `!ADMIN_ALLOW_MOCK_ADAPTERS`.
 */
@Injectable()
export class MockUsersRepository implements UsersRepository {
  private readonly allowMocks = inject(ADMIN_ALLOW_MOCK_ADAPTERS);
  private users: AdminDirectoryUser[] = createInitialMockUsers();
  private organisations: AdminOrganisationSummary[] = SEED_ORGANISATIONS.map((o) => ({ ...o }));
  private restrictions: AdminUserRestrictionEvent[] = createInitialRestrictions();

  private isMockAllowed(): boolean {
    return canExecuteMockUsers(isDevMode(), this.allowMocks);
  }

  queryUsers(query: AdminUsersQuery): Observable<AdminUsersQueryResponse> {
    if (!this.isMockAllowed()) {
      return this.mockDisabledError();
    }

    const q = query.search.trim().toLowerCase();
    const filtered = this.users.filter((user) => {
      if (query.roleFilter === 'STAFF') {
        if (user.category !== 'SiteSupervisor') {
          return false;
        }
      } else if (query.roleFilter !== 'ALL' && user.category !== query.roleFilter) {
        return false;
      }

      if (query.stateFilter !== 'ALL' && user.accountState !== query.stateFilter) {
        return false;
      }

      if (!q) {
        return true;
      }

      // Search solely on allowlisted non-PII keys (ID, display name, org name)
      return (
        user.userId.toLowerCase().includes(q) ||
        user.displayName.toLowerCase().includes(q) ||
        (user.organisationName ?? '').toLowerCase().includes(q)
      );
    });

    const sorted = [...filtered].sort((a, b) => {
      switch (query.sortBy) {
        case 'nameAsc':
          return a.displayName.localeCompare(b.displayName);
        case 'stateAsc':
          return a.accountState.localeCompare(b.accountState);
        case 'registeredAtDesc':
        default:
          return b.registeredAtUtc.localeCompare(a.registeredAtUtc);
      }
    });

    const pageResult = paginateItems(
      sorted.map((u) => structuredClone(u)),
      query.page,
      query.pageSize,
    );

    return of({
      pageResult,
      counts: {
        total: this.users.length,
        owners: this.users.filter((u) => u.category === 'ProjectOwner').length,
        contractors: this.users.filter((u) => u.category === 'ContractorPM').length,
        staff: this.users.filter((u) => u.category === 'SiteSupervisor').length,
        active: this.users.filter((u) => u.accountState === 'Active').length,
        pending: this.users.filter((u) => u.accountState === 'Pending').length,
        suspended: this.users.filter((u) => u.accountState === 'Suspended').length,
      },
    });
  }

  getUserDetail(userId: string): Observable<AdminDirectoryUserDetail> {
    if (!this.isMockAllowed()) {
      return this.mockDisabledError();
    }

    const found = this.users.find((u) => u.userId === userId);
    if (!found) {
      return this.problemError(404, 'USER_NOT_FOUND', 'Requested user directory record not found.');
    }

    return of(this.buildDetail(found));
  }

  suspendUser(request: AdminSuspendUserRequest): Observable<AdminDirectoryUserDetail> {
    if (!this.isMockAllowed()) {
      return this.mockDisabledError();
    }

    if (request.targetUserId === request.actorAdminId) {
      return this.problemError(
        422,
        'ADMIN_SELF_SUSPENSION_FORBIDDEN',
        'Administrators cannot suspend their own privileged account.',
      );
    }

    const existing = this.users.find((u) => u.userId === request.targetUserId);
    if (!existing) {
      return this.problemError(404, 'USER_NOT_FOUND', 'Target user record not found.');
    }
    if (existing.rowVersion !== request.expectedRowVersion) {
      return this.problemError(
        409,
        'CONCURRENCY_CONFLICT',
        'User record version is stale. Refresh before recording suspension.',
      );
    }

    const validationError = validateSuspendRequest(
      existing,
      request.actorAdminId,
      request.policyRef,
      request.reason,
    );
    if (validationError) {
      return this.problemError(422, 'INVALID_SUSPENSION_REQUEST', validationError);
    }

    const event: AdminUserRestrictionEvent = {
      id: `RST-${Date.now()}`,
      targetUserId: existing.userId,
      action: 'Restrict',
      previousState: existing.accountState,
      newState: 'Suspended',
      policyRef: request.policyRef.trim(),
      reason: request.reason.trim(),
      actingAdminName: 'Platform Admin (Dev Fixture)',
      timestampUtc: new Date().toISOString(),
      isSyntheticDevRecord: true,
    };

    const updated: AdminDirectoryUser = {
      ...existing,
      accountState: 'Suspended',
      tokenVersion: existing.tokenVersion + 1,
      activeSessionCount: 0,
      rowVersion: existing.rowVersion + 1,
    };

    this.users = this.users.map((u) => (u.userId === updated.userId ? updated : u));
    this.restrictions = [event, ...this.restrictions];
    return of(this.buildDetail(updated));
  }

  reactivateUser(request: AdminReactivateUserRequest): Observable<AdminDirectoryUserDetail> {
    if (!this.isMockAllowed()) {
      return this.mockDisabledError();
    }

    const existing = this.users.find((u) => u.userId === request.targetUserId);
    if (!existing) {
      return this.problemError(404, 'USER_NOT_FOUND', 'Target user record not found.');
    }
    if (existing.rowVersion !== request.expectedRowVersion) {
      return this.problemError(
        409,
        'CONCURRENCY_CONFLICT',
        'User record version is stale. Refresh before reactivating.',
      );
    }

    const validationError = validateReactivateRequest(existing, request.reason);
    if (validationError) {
      return this.problemError(422, 'INVALID_REACTIVATION_REQUEST', validationError);
    }

    const event: AdminUserRestrictionEvent = {
      id: `RST-${Date.now()}`,
      targetUserId: existing.userId,
      action: 'Reactivate',
      previousState: existing.accountState,
      newState: 'Active',
      policyRef: 'REINSTATE',
      reason: request.reason.trim(),
      actingAdminName: 'Platform Admin (Dev Fixture)',
      timestampUtc: new Date().toISOString(),
      isSyntheticDevRecord: true,
    };

    const updated: AdminDirectoryUser = {
      ...existing,
      accountState: 'Active',
      rowVersion: existing.rowVersion + 1,
    };

    this.users = this.users.map((u) => (u.userId === updated.userId ? updated : u));
    this.restrictions = [event, ...this.restrictions];
    return of(this.buildDetail(updated));
  }

  private buildDetail(user: AdminDirectoryUser): AdminDirectoryUserDetail {
    const org = user.organisationId
      ? this.organisations.find((o) => o.orgId === user.organisationId) ?? null
      : null;

    const relatedOrganisationUsers = user.organisationId
      ? this.users
          .filter((u) => u.organisationId === user.organisationId && u.userId !== user.userId)
          .map((u) => ({
            userId: u.userId,
            displayName: u.displayName,
            category: u.category,
            accountState: u.accountState,
          }))
      : [];

    const restrictionHistory = this.restrictions
      .filter((r) => r.targetUserId === user.userId)
      .map((r) => structuredClone(r));

    return {
      user: structuredClone({
        ...user,
        organisationFeaturedOnLanding: org?.featuredOnLanding ?? false,
      }),
      organisation: org ? structuredClone(org) : null,
      relatedOrganisationUsers,
      restrictionHistory,
    };
  }

  setLandingVisibility(
    organisationId: string,
    featured: boolean,
  ): Observable<{ orgId: string; featuredOnLanding: boolean }> {
    if (!this.isMockAllowed()) {
      return this.mockDisabledError();
    }
    const org = this.organisations.find((o) => o.orgId === organisationId);
    if (!org) {
      return this.problemError(404, 'ORG_NOT_FOUND', 'Organisation record not found.');
    }
    if (featured && org.verificationState !== 'Verified') {
      return this.problemError(
        400,
        'ORG_NOT_VERIFIED',
        'Only Verified contractor organisations can be featured on the public Landing Page.',
      );
    }
    this.organisations = this.organisations.map((o) =>
      o.orgId === organisationId ? { ...o, featuredOnLanding: featured } : o,
    );
    this.users = this.users.map((u) =>
      u.organisationId === organisationId ? { ...u, organisationFeaturedOnLanding: featured } : u,
    );
    return of({ orgId: organisationId, featuredOnLanding: featured });
  }

  private mockDisabledError<T>(): Observable<T> {
    return this.problemError(
      403,
      'MOCK_GOVERNANCE_DISABLED',
      'Development user directory fixtures cannot execute in production builds.',
    );
  }

  private problemError<T>(status: number, errorCode: string, detail: string): Observable<T> {
    return throwError(
      () =>
        new ApiProblemError({
          type: 'https://buildzync.example/problems/users',
          title: 'Users governance operation blocked',
          status,
          detail,
          errorCode,
        }),
    );
  }
}
