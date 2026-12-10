/**
 * Admin Governance Domain & Metadata-Only Projection Models (ADM-PRIV-01 & ADM-STATE-01).
 * Note: AccountState and BusinessVerificationState are strictly independent state machines.
 * AdminProjectMetadata omits private contract values, financial progress, full street addresses,
 * Owner contact info, private chats, bank slips, and Company AI Vault records.
 */

export type AccountState = 'Pending' | 'Active' | 'Suspended' | 'Deactivated';

export type BusinessVerificationState =
  | 'NotSubmitted'
  | 'Pending Review'
  | 'Needs Information'
  | 'Verified'
  | 'Rejected'
  | 'Expired'
  | 'Revoked'
  | 'Appealed';

export type DashboardPeriod = '30d' | '90d' | 'all';

export type AdminProjectLifecycleStatus = 'Draft' | 'Tendering' | 'Active' | 'OnHold' | 'Completed';

export interface AdminDashboardSummary {
  readonly period: DashboardPeriod;
  readonly totalNonAdminUsers: number;
  readonly totalProjectsCount: number;
  readonly pendingVerificationCount: number;
  readonly unreadNotificationsCount: number;
  readonly userGrowthPercent: number;
  readonly projectGrowthPercent: number;
  readonly roleDistribution: readonly {
    readonly roleLabel: string;
    readonly count: number;
    readonly percentage: number;
    readonly colorToken: string;
  }[];
}

export interface AdminUserSummary {
  readonly userId: string;
  readonly fullName: string;
  readonly email: string;
  readonly category: 'ProjectOwner' | 'ContractorPM' | 'SiteSupervisor';
  readonly organisationName: string | null;
  readonly accountState: AccountState;
  readonly registeredAtUtc: string;
  readonly tokenVersion: number;
}

/**
 * Privacy-minimised metadata projection per ADM-PRIV-01.
 * Forbidden fields (contract sum, financial progress, street address, owner contact) are absent.
 */
export interface AdminProjectMetadata {
  readonly projectId: string;
  readonly projectCode: string;
  readonly title: string;
  readonly district: string;
  readonly originType: 'OwnerTender' | 'ContractorPrivate';
  readonly lifecycleStatus: AdminProjectLifecycleStatus;
  readonly contractorOrgName: string | null;
  readonly createdAtUtc: string;
  readonly complianceStatus: 'Standard' | 'FlaggedMetadata';
}

export interface VerificationQueueSummary {
  readonly submissionId: string;
  readonly organisationId: string;
  readonly companyName: string;
  readonly brn: string;
  readonly cidaGrade: string;
  readonly verificationState: BusinessVerificationState;
  readonly accountState: AccountState;
  readonly evidenceVersion: number;
  readonly submittedAtUtc: string;
  readonly rowVersion: number;
}

export interface AuditLogSummary {
  readonly auditEventId: string;
  readonly occurredAtUtc: string;
  readonly actorDisplay: string;
  readonly actionType: string;
  readonly targetEntity: string;
  readonly targetId: string;
  readonly outcome: 'Success' | 'Failed';
  readonly correlationId: string;
}
