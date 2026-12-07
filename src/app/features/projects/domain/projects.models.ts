import { AdminProjectLifecycleStatus } from '../../../core/models/admin-governance.model';
import { PaginatedResult } from '../../../core/models/admin-pagination.model';

export type AdminProjectLifecycleFilter = 'ALL' | AdminProjectLifecycleStatus;

export type SriLankanDistrict =
  | 'Colombo'
  | 'Gampaha'
  | 'Kandy'
  | 'Galle'
  | 'Kurunegala'
  | 'Kalutara'
  | 'Matara'
  | 'Jaffna';

export interface AdminProjectLifecycleEvent {
  readonly id: string;
  readonly actionType: string;
  readonly summary: string;
  readonly actorRoleLabel: string;
  readonly occurredAtUtc: string;
}

/**
 * Strict Metadata-Only Admin Project Projection (ADM-SCR-005 / ADM-PRIV-01 / GAP-ADM-13).
 * Forbidden fields omitted from both DTO and UI:
 * contractSum, financialProgress, physicalProgress, sitePlotAddress, ownerEmail, ownerPhone,
 * boqPricing, wageRates, margins, bankSlips, privateChats, companyAiVault, sitePhotos.
 */
export interface AdminProjectListItem {
  readonly projectId: string;
  readonly projectCode: string;
  readonly title: string;
  readonly district: SriLankanDistrict | string;
  readonly categoryLabel: string;
  readonly originType: 'OwnerTender' | 'ContractorPrivate';
  readonly lifecycleStatus: AdminProjectLifecycleStatus;
  readonly complianceStatus: 'Standard' | 'FlaggedMetadata';
  readonly createdAtUtc: string;
}

export interface AdminProjectDetail extends AdminProjectListItem {
  readonly rowVersion?: number;
  readonly updatedAtUtc: string;
  readonly ownerOrgRef: string;
  readonly contractorOrgId: string | null;
  readonly contractorOrgName: string | null;
  readonly contractorCidaGrade: string | null;
  readonly lifecycleEvents: readonly AdminProjectLifecycleEvent[];
}

export interface AdminProjectHoldRequest {
  readonly reason: string;
  readonly expectedRowVersion?: number;
}

export interface AdminProjectRegistryCounts {
  readonly total: number;
  readonly draft: number;
  readonly tendering: number;
  readonly active: number;
  readonly onHold: number;
  readonly completed: number;
}

export interface AdminProjectsQuery {
  readonly search: string;
  readonly lifecycleStatus: AdminProjectLifecycleFilter;
  readonly district: string;
  readonly page: number;
  readonly pageSize: number;
}

export interface AdminProjectsQueryResponse {
  readonly pageResult: PaginatedResult<AdminProjectListItem>;
  readonly counts: AdminProjectRegistryCounts;
  readonly availableDistricts: readonly string[];
}

export function formatProjectDate(isoUtc: string | null | undefined): string {
  if (!isoUtc) {
    return 'Not recorded';
  }
  const date = new Date(isoUtc);
  if (Number.isNaN(date.getTime())) {
    return 'Invalid date';
  }
  return new Intl.DateTimeFormat('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(date);
}
