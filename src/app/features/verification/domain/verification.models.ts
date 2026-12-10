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

export type VerificationTier = 'None' | 'IdentityVerified' | 'BusinessVerified' | 'CidaVerified';

export type VerificationChecklistCode =
  | 'CHK-NIC-SELFIE'
  | 'CHK-IDENTITY-CONTACT'
  | 'CHK-BR-MATCH'
  | 'CHK-CIDA-ACTIVE'
  | 'CHK-BRN'
  | 'CHK-CIDA'
  | 'CHK-TAX'
  | 'CHK-ID';

export interface VerificationEvidenceFile {
  readonly fileId: string;
  readonly docType: string;
  readonly fileName: string;
  readonly fileFormat: string;
  readonly mimeType?: string;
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
  readonly requiredForTiers?: readonly VerificationTier[];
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
  readonly applicantEmail?: string;
  readonly applicantPhone?: string;
  readonly applicantNicNumber?: string;
  readonly district: string;
  readonly serviceDistricts?: readonly string[];
  readonly serviceCategories?: readonly string[];
  readonly yearsInBusiness: number;
  readonly businessRegNo: string;
  readonly cidaGrade: string;
  readonly cidaRegNo?: string;
  readonly cidaSpecialty?: string;
  readonly cidaExpiresAt?: string | null;
  readonly isCidaExpired?: boolean;
  readonly requestedTier?: VerificationTier;
  readonly currentTier?: VerificationTier;
  readonly effectiveTier?: VerificationTier;
  readonly rejectionRationale?: string | null;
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
  readonly approvedTier?: Exclude<VerificationTier, 'None'>;
  readonly cidaGrade?: string;
  readonly cidaRegNo?: string;
  readonly cidaSpecialty?: string;
  readonly cidaExpiresAt?: string;
}

export function formatTrustTierLabel(tier?: VerificationTier, cidaGrade?: string): string {
  if (tier === 'CidaVerified') {
    const g = cidaGrade?.trim();
    return g && g.toLowerCase() !== 'pending'
      ? `✓ CIDA Verified • Grade ${g}`
      : '✓ CIDA Verified';
  }
  if (tier === 'BusinessVerified') return '✓ Business Verified';
  if (tier === 'IdentityVerified') return '✓ Identity Verified';
  return 'Not Assigned';
}

export function defaultScopeForTier(tier: Exclude<VerificationTier, 'None'>, cidaGrade?: string): string {
  if (tier === 'IdentityVerified') return 'Identity Verified — Independent Builder';
  if (tier === 'BusinessVerified') return 'Business Verified — Registered Construction Firm';
  const g = cidaGrade?.trim();
  return g && g.toLowerCase() !== 'pending'
    ? `CIDA Verified • Grade ${g}`
    : 'CIDA Verified — Registered Contractor';
}

export function getRequiredChecklistForTier(
  checklist: readonly VerificationChecklistItem[],
  tier?: Exclude<VerificationTier, 'None'>,
): readonly VerificationChecklistItem[] {
  if (!tier) {
    return checklist;
  }
  const hasTierTags = checklist.some((item) => (item.requiredForTiers?.length ?? 0) > 0);
  if (hasTierTags) {
    return checklist.filter((item) => !item.requiredForTiers || item.requiredForTiers.includes(tier));
  }
  // Fallback for legacy 4-item checklist
  if (tier === 'IdentityVerified') {
    return checklist.filter((item) => item.code === 'CHK-ID' || item.code === 'CHK-NIC-SELFIE' || item.code === 'CHK-IDENTITY-CONTACT');
  }
  if (tier === 'BusinessVerified') {
    return checklist.filter((item) => item.code !== 'CHK-CIDA' && item.code !== 'CHK-CIDA-ACTIVE' && item.code !== 'CHK-TAX');
  }
  return checklist;
}

export interface VerificationEvidencePreviewResult {
  readonly fileId: string;
  readonly docType: string;
  readonly fileName: string;
  readonly fileFormat: string;
  readonly mimeType?: string;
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
  approvedTier?: Exclude<VerificationTier, 'None'>,
): string | null {
  if (!isDecisionAllowedForState(caseDetail.verificationState, mode)) {
    return `Decision "${mode}" is not permitted from verification state "${caseDetail.verificationState}".`;
  }

  const trimmedReason = reason.trim();
  if (trimmedReason.length < 5) {
    return 'Enter at least 5 characters explaining the verification decision for the audit log.';
  }

  if (mode === 'Approve') {
    const requiredItems = getRequiredChecklistForTier(caseDetail.checklist, approvedTier);
    const remainingChecklist = requiredItems.filter((item) => !item.checked).length;
    if (remainingChecklist > 0) {
      return `Complete all ${remainingChecklist} remaining compliance checklist item(s) before approving.`;
    }
    const requiresExpiry = !approvedTier || approvedTier === 'CidaVerified';
    if (requiresExpiry) {
      if (!expiresAtDate || !/^\d{4}-\d{2}-\d{2}$/.test(expiresAtDate)) {
        return 'Select a valid certificate expiry date (YYYY-MM-DD).';
      }
      const todayIso = new Date().toISOString().slice(0, 10);
      if (expiresAtDate <= todayIso) {
        return 'Certificate expiry date must be in the future.';
      }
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
