import { AccountState, BusinessVerificationState } from '../../../core/models/admin-governance.model';

export const DEFAULT_VERIFICATION_SCOPE =
  'Business Registration & CIDA Grade Documented (Not Workmanship Guarantee)';

export type VerificationDecisionMode = 'Approve' | 'Needs Information' | 'Rejected' | 'Revoked';

export type VerificationReviewTab = 'overview' | 'evidence' | 'checklist' | 'history';

export type VerificationEvidenceStatus =
  | 'Available'
  | 'Missing'
  | 'Unsupported'
  | 'ExpiredAccess'
  | 'DeniedAccess';

export type VerificationChecklistCode = 'CHK-BRN' | 'CHK-CIDA' | 'CHK-TAX' | 'CHK-ID';

export interface VerificationEvidenceFile {
  readonly fileId: string;
  readonly docType: string;
  readonly fileName: string;
  readonly fileFormat: string;
  readonly sizeLabel: string;
  readonly uploadedAtUtc: string;
  readonly status: VerificationEvidenceStatus;
  readonly previewSummary?: string;
  readonly failureHint?: string;
}

export interface VerificationEvidenceVersion {
  readonly version: number;
  readonly uploadedAtUtc: string;
  readonly submittedByName: string;
  readonly files: readonly VerificationEvidenceFile[];
}

export interface VerificationChecklistItem {
  readonly code: VerificationChecklistCode;
  readonly label: string;
  readonly description: string;
  readonly checked: boolean;
  readonly notes: string;
}

export interface VerificationDecisionRecord {
  readonly id: string;
  readonly evidenceVersion: number;
  readonly decision: BusinessVerificationState;
  readonly verifiedScope: string;
  readonly expiresAtUtc: string | null;
  readonly reason: string;
  readonly adminName: string;
  readonly timestampUtc: string;
  readonly isSyntheticDevRecord?: boolean;
}

export interface VerificationAppealInfo {
  readonly appealId: string;
  readonly statement: string;
  readonly submittedAtUtc: string;
  readonly previousDecision: BusinessVerificationState;
  readonly status: 'AppealPending' | 'AppealReviewed';
  readonly evidenceVersion: number;
}

/**
 * Permitted Admin Business Verification Dossier (ADM-SCR-006).
 * Strictly enforces ADM-PRIV-01 & ADM-STATE-01:
 * - No contractor project contract sums, wages, bank slips, chats, or AI Vault records.
 * - accountState and verificationState remain independent dimensions.
 */
export interface VerificationCaseDetail {
  readonly id: string;
  readonly orgId: string;
  readonly companyName: string;
  readonly legalName: string;
  readonly applicantName: string;
  readonly district: string;
  readonly yearsInBusiness: number;
  readonly businessRegNo: string;
  readonly cidaGrade: string;
  readonly accountState: AccountState;
  readonly verificationState: BusinessVerificationState;
  readonly featuredOnLanding?: boolean;
  readonly currentEvidenceVersion: number;
  readonly rowVersion: number;
  readonly submittedAtUtc: string;
  readonly verifiedScope?: string;
  readonly certificateExpiresAtUtc?: string | null;
  readonly evidenceHistory: readonly VerificationEvidenceVersion[];
  readonly checklist: readonly VerificationChecklistItem[];
  readonly decisionHistory: readonly VerificationDecisionRecord[];
  readonly appeal?: VerificationAppealInfo;
}

export interface VerificationChecklistUpdateRequest {
  readonly caseId: string;
  readonly code: VerificationChecklistCode;
  readonly checked: boolean;
  readonly notes: string;
  readonly expectedRowVersion: number;
}

export interface VerificationDecisionRequest {
  readonly caseId: string;
  readonly decision: Extract<
    BusinessVerificationState,
    'Verified' | 'Needs Information' | 'Rejected' | 'Revoked'
  >;
  readonly reason: string;
  readonly expectedRowVersion: number;
  readonly verifiedScope?: string;
  readonly expiresAtUtc?: string;
}

export interface VerificationEvidencePreviewResult {
  readonly fileId: string;
  readonly docType: string;
  readonly fileName: string;
  readonly fileFormat: string;
  readonly sizeLabel: string;
  readonly version: number;
  readonly uploadedAtUtc: string;
  readonly summaryText: string;
  readonly disclaimer: string;
  readonly grantExpiresAtUtc: string;
  readonly fileAssetId?: string | null;
  readonly downloadUrl?: string | null;
  readonly previewUrl?: string | null;
  readonly storageProvider?: string | null;
}

export interface VerificationStatusKpi {
  readonly state: BusinessVerificationState;
  readonly label: string;
  readonly count: number;
  readonly icon: string;
  readonly boxClass: string;
}

export function mapModeToTargetState(
  mode: VerificationDecisionMode,
): VerificationDecisionRequest['decision'] {
  return mode === 'Approve' ? 'Verified' : mode;
}

export function isDecisionAllowedForState(
  currentState: BusinessVerificationState,
  mode: VerificationDecisionMode,
): boolean {
  const target = mapModeToTargetState(mode);
  if (currentState === target) {
    return false;
  }
  switch (mode) {
    case 'Approve':
    case 'Needs Information':
    case 'Rejected':
      return (
        currentState === 'Pending Review' ||
        currentState === 'Needs Information' ||
        currentState === 'Appealed' ||
        currentState === 'Expired'
      );
    case 'Revoked':
      return currentState === 'Verified';
  }
}

export function validateVerificationDecision(
  caseDetail: VerificationCaseDetail,
  mode: VerificationDecisionMode,
  reason: string,
  expiresAtDate: string,
): string | null {
  if (!isDecisionAllowedForState(caseDetail.verificationState, mode)) {
    return `Decision "${mode}" is not permitted from verification state "${caseDetail.verificationState}".`;
  }

  const trimmedReason = reason.trim();
  if (trimmedReason.length < 5) {
    return 'Enter at least 5 characters explaining the verification decision for the audit log.';
  }

  if (mode === 'Approve') {
    const remainingChecklist = caseDetail.checklist.filter((item) => !item.checked).length;
    if (remainingChecklist > 0) {
      return `Complete all ${remainingChecklist} remaining compliance checklist item(s) before approving.`;
    }
    if (!expiresAtDate || !/^\d{4}-\d{2}-\d{2}$/.test(expiresAtDate)) {
      return 'Select a valid certificate expiry date (YYYY-MM-DD).';
    }
    const todayIso = new Date().toISOString().slice(0, 10);
    if (expiresAtDate <= todayIso) {
      return 'Certificate expiry date must be in the future.';
    }
  }

  return null;
}

export function formatVerificationDate(isoUtc: string | null | undefined): string {
  if (!isoUtc) {
    return 'Not set';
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

export function formatVerificationDateTime(isoUtc: string | null | undefined): string {
  if (!isoUtc) {
    return 'Not set';
  }
  const date = new Date(isoUtc);
  if (Number.isNaN(date.getTime())) {
    return 'Invalid date';
  }
  return new Intl.DateTimeFormat('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    timeZone: 'UTC',
  }).format(date) + ' UTC';
}
