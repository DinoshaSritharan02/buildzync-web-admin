import { AccountState, BusinessVerificationState } from '../../../core/models/admin-governance.model';
import { PaginatedResult } from '../../../core/models/admin-pagination.model';

export type AdminUserCategory = 'ProjectOwner' | 'ContractorPM' | 'SiteSupervisor';

export type AdminUserRoleFilter = 'ALL' | 'ProjectOwner' | 'ContractorPM' | 'STAFF';

export type AdminUserStateFilter = 'ALL' | AccountState;

export type AdminUserSortField = 'registeredAtDesc' | 'nameAsc' | 'stateAsc';

export interface AdminLinkedProjectSummary {
  readonly projectId: string;
  readonly projectCode: string;
  readonly title: string;
}

export interface AdminOrganisationSummary {
  readonly orgId: string;
  readonly companyName: string;
  readonly businessRegNo: string;
  readonly cidaGrade: string;
  readonly district: string;
  readonly verificationState: BusinessVerificationState;
  readonly featuredOnLanding?: boolean;
  readonly memberCount: number;
}

export interface AdminUserRestrictionEvent {
  readonly id: string;
  readonly targetUserId: string;
  readonly action: 'Restrict' | 'Reactivate';
  readonly previousState: AccountState;
  readonly newState: AccountState;
  readonly policyRef: string;
  readonly reason: string;
  readonly actingAdminName: string;
  readonly timestampUtc: string;
  readonly isSyntheticDevRecord?: boolean;
}

/**
 * Privacy-minimised User Directory Projection (ADM-SCR-004 / ADM-PRIV-01).
 * Omits raw private phone numbers, passwords, tokens, and unapproved PII fields.
 * accountState and organisationVerificationState remain strictly independent.
 */
export interface AdminDirectoryUser {
  readonly userId: string;
  readonly displayName: string;
  readonly category: AdminUserCategory;
  readonly organisationId: string | null;
  readonly organisationName: string | null;
  readonly organisationVerificationState: BusinessVerificationState | null;
  readonly organisationFeaturedOnLanding?: boolean;
  readonly accountState: AccountState;
  readonly registeredAtUtc: string;
  readonly tokenVersion: number;
  readonly activeSessionCount: number;
  readonly rowVersion: number;
  readonly linkedProjects: readonly AdminLinkedProjectSummary[];
}

export interface AdminDirectoryUserDetail {
  readonly user: AdminDirectoryUser;
  readonly organisation: AdminOrganisationSummary | null;
  readonly relatedOrganisationUsers: readonly Pick<
    AdminDirectoryUser,
    'userId' | 'displayName' | 'category' | 'accountState'
  >[];
  readonly restrictionHistory: readonly AdminUserRestrictionEvent[];
}

export interface AdminUsersSummaryCounts {
  readonly total: number;
  readonly owners: number;
  readonly contractors: number;
  readonly staff: number;
  readonly active: number;
  readonly pending: number;
  readonly suspended: number;
}

export interface AdminUsersQuery {
  readonly search: string;
  readonly roleFilter: AdminUserRoleFilter;
  readonly stateFilter: AdminUserStateFilter;
  readonly sortBy: AdminUserSortField;
  readonly page: number;
  readonly pageSize: number;
}

export interface AdminUsersQueryResponse {
  readonly pageResult: PaginatedResult<AdminDirectoryUser>;
  readonly counts: AdminUsersSummaryCounts;
}

export interface AdminSuspendUserRequest {
  readonly targetUserId: string;
  readonly actorAdminId: string;
  readonly policyRef: string;
  readonly reason: string;
  readonly expectedRowVersion: number;
}

export interface AdminReactivateUserRequest {
  readonly targetUserId: string;
  readonly reason: string;
  readonly expectedRowVersion: number;
}

export function formatAdminRoleLabel(category: AdminUserCategory): string {
  switch (category) {
    case 'ProjectOwner':
      return 'Project Owner';
    case 'ContractorPM':
      return 'Main Contractor';
    case 'SiteSupervisor':
      return 'Contractor Staff';
  }
}

export function isContractorManagedStaff(category: AdminUserCategory): boolean {
  return category === 'SiteSupervisor';
}

export function validateSuspendRequest(
  user: AdminDirectoryUser,
  actorAdminId: string | null | undefined,
  policyRef: string,
  reason: string,
): string | null {
  if (isContractorManagedStaff(user.category)) {
    return 'Site Supervisor accounts are managed exclusively by their Contractor Organisation (Contractor PM).';
  }
  if (actorAdminId && user.userId === actorAdminId) {
    return 'Administrators cannot suspend their own privileged account.';
  }
  if (user.accountState === 'Suspended' || user.accountState === 'Deactivated') {
    return `Cannot suspend an account in "${user.accountState}" state.`;
  }
  if (policyRef.trim().length < 3) {
    return 'Enter a valid policy or incident reference (minimum 3 characters).';
  }
  if (reason.trim().length < 8) {
    return 'Enter a detailed suspension rationale (minimum 8 characters) for the audit log.';
  }
  return null;
}

export function validateReactivateRequest(
  user: AdminDirectoryUser,
  reason: string,
): string | null {
  if (isContractorManagedStaff(user.category)) {
    return 'Site Supervisor accounts are managed exclusively by their Contractor Organisation (Contractor PM).';
  }
  if (user.accountState !== 'Suspended') {
    return `Only Suspended accounts can be reactivated (current state: "${user.accountState}").`;
  }
  if (reason.trim().length < 5) {
    return 'Enter a documented clearance rationale (minimum 5 characters) before reactivating.';
  }
  return null;
}

export function formatDirectoryDate(isoUtc: string | null | undefined): string {
  if (!isoUtc) {
    return 'Not recorded';
  }
  const parsed = new Date(isoUtc);
  if (Number.isNaN(parsed.getTime())) {
    return 'Invalid date';
  }
  return new Intl.DateTimeFormat('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(parsed);
}
