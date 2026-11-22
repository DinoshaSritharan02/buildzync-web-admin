import { DashboardPeriod } from '../../../core/models/admin-governance.model';

export interface DashboardRegistrationPoint {
  readonly label: string;
  readonly projectOwners: number;
  readonly mainContractors: number;
  readonly contractorStaff: number;
}

export interface DashboardRoleSegment {
  readonly categoryKey: 'ProjectOwner' | 'ContractorPM' | 'SiteSupervisor';
  readonly roleLabel: string;
  readonly count: number;
  readonly percentage: number;
  readonly colorHex: string;
}

export interface AdminDashboardAnalytics {
  readonly period: DashboardPeriod;
  readonly totalNonAdminUsers: number;
  readonly totalProjectsCount: number;
  readonly pendingVerificationCount: number;
  readonly unreadNotificationsCount: number;
  readonly userGrowthPercent: number | null;
  readonly projectGrowthPercent: number | null;
  readonly verificationSource: 'verification-repository' | 'gateway-summary';
  readonly registrationTrends: readonly DashboardRegistrationPoint[];
  readonly roleDistribution: readonly DashboardRoleSegment[];
}

export const PENDING_VERIFICATION_STATES = new Set<string>([
  'Pending Review',
  'Needs Information',
  'Appealed',
]);
