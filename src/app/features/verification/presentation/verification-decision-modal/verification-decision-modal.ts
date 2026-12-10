import {
  Component,
  ElementRef,
  HostListener,
  computed,
  effect,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { BzIconComponent } from '../../../../shared/components/bz-icon/bz-icon';
import {
  DEFAULT_VERIFICATION_SCOPE,
  VerificationCaseDetail,
  VerificationDecisionMode,
  VerificationDecisionRequest,
  VerificationTier,
  defaultScopeForTier,
  getRequiredChecklistForTier,
  mapModeToTargetState,
  validateVerificationDecision,
} from '../../domain/verification.models';

function defaultExpiryOneYearIsoDate(): string {
  const date = new Date();
  date.setUTCFullYear(date.getUTCFullYear() + 1);
  return date.toISOString().slice(0, 10);
}

function minFutureIsoDate(): string {
  const date = new Date();
  date.setUTCDate(date.getUTCDate() + 1);
  return date.toISOString().slice(0, 10);
}

@Component({
  selector: 'app-verification-decision-modal',
  standalone: true,
  imports: [FormsModule, BzIconComponent],
  templateUrl: './verification-decision-modal.html',
  styleUrl: './verification-decision-modal.scss',
})
export class VerificationDecisionModalComponent {
  readonly caseDetail = input.required<VerificationCaseDetail>();
  readonly mode = input.required<VerificationDecisionMode>();
  readonly submitting = input<boolean>(false);
  readonly errorMsg = input<string>('');
  readonly checklistComplete = input<boolean>(false);
  readonly remainingChecks = input<number>(0);

  readonly confirmDecision = output<VerificationDecisionRequest>();
  readonly cancelModal = output<void>();

  readonly reasonField = viewChild<ElementRef<HTMLTextAreaElement>>('reasonField');

  readonly approvedTier = signal<Exclude<VerificationTier, 'None'>>('IdentityVerified');
  readonly cidaGrade = signal<string>('');
  readonly cidaRegNo = signal<string>('');
  readonly cidaSpecialty = signal<string>('Building Construction');
  readonly verifiedScope = signal<string>(DEFAULT_VERIFICATION_SCOPE);
  readonly expiresAtDate = signal<string>(defaultExpiryOneYearIsoDate());
  readonly minExpiryDate = minFutureIsoDate();
  readonly reason = signal<string>('');
  readonly validationError = signal<string>('');

  readonly cidaGrades = ['CS2', 'CS1', 'C1', 'C2', 'C3', 'C4', 'C5', 'C6', 'C7', 'C8', 'C9'];

  readonly selectedTierRemainingChecks = computed(() => {
    const detail = this.caseDetail();
    const required = getRequiredChecklistForTier(detail.checklist, this.approvedTier());
    return required.filter((item) => !item.checked).length;
  });

  readonly selectedTierChecklistReady = computed(() => this.selectedTierRemainingChecks() === 0);

  readonly modalTitle = computed(() => {
    switch (this.mode()) {
      case 'Approve':
        return 'Approve & Assign Trust Badge';
      case 'Needs Information':
        return 'Request Correction';
      case 'Rejected':
        return 'Reject Verification';
      case 'Revoked':
        return 'Revoke Verification Badge';
    }
  });

  readonly confirmLabel = computed(() => {
    if (this.submitting()) {
      return 'Submitting...';
    }
    switch (this.mode()) {
      case 'Approve':
        return 'Approve & Assign Badge';
      case 'Needs Information':
        return 'Send Correction Request';
      case 'Rejected':
        return 'Confirm Rejection';
      case 'Revoked':
        return 'Confirm Revocation';
    }
  });

  readonly confirmButtonClass = computed(() => {
    switch (this.mode()) {
      case 'Approve':
        return 'bz-btn bz-btn-primary';
      case 'Needs Information':
        return 'bz-btn bz-btn-navy';
      case 'Rejected':
      case 'Revoked':
        return 'bz-btn bz-btn-danger';
    }
  });

  readonly reasonLabel = computed(() => {
    switch (this.mode()) {
      case 'Approve':
        return 'Approval Rationale (Audit Trail)';
      case 'Needs Information':
        return 'Unclear / Missing Documents (Correction Instructions)';
      case 'Rejected':
        return 'Rejection Rationale (Mandatory Audit Trail)';
      case 'Revoked':
        return 'Revocation Rationale (Mandatory Audit Trail)';
    }
  });

  readonly combinedError = computed(() => this.validationError() || this.errorMsg());

  constructor() {
    effect(() => {
      const currentMode = this.mode();
      const detail = this.caseDetail();
      this.validationError.set('');
      if (currentMode === 'Approve') {
        const defaultTier: Exclude<VerificationTier, 'None'> =
          detail.requestedTier && detail.requestedTier !== 'None'
            ? detail.requestedTier
            : detail.cidaGrade && detail.cidaGrade.toLowerCase() !== 'pending'
              ? 'CidaVerified'
              : detail.businessRegNo && !detail.businessRegNo.startsWith('PENDING-')
                ? 'BusinessVerified'
                : 'IdentityVerified';
        this.approvedTier.set(defaultTier);
        this.cidaGrade.set(detail.cidaGrade && detail.cidaGrade.toLowerCase() !== 'pending' ? detail.cidaGrade : '');
        this.cidaRegNo.set(detail.cidaRegNo || '');
        this.cidaSpecialty.set(detail.cidaSpecialty || 'Building Construction');
        this.verifiedScope.set(defaultScopeForTier(defaultTier, detail.cidaGrade));
        this.expiresAtDate.set(detail.cidaExpiresAt || detail.certificateExpiresAtUtc?.slice(0, 10) || defaultExpiryOneYearIsoDate());
      }
      queueMicrotask(() => this.reasonField()?.nativeElement.focus());
    });
  }

  onSelectTier(tier: Exclude<VerificationTier, 'None'>): void {
    this.approvedTier.set(tier);
    this.verifiedScope.set(defaultScopeForTier(tier, this.cidaGrade() || this.caseDetail().cidaGrade));
    this.validationError.set('');
  }

  onGradeChange(grade: string): void {
    this.cidaGrade.set(grade);
    if (this.approvedTier() === 'CidaVerified') {
      this.verifiedScope.set(defaultScopeForTier('CidaVerified', grade));
    }
  }

  @HostListener('document:keydown.escape')
  onEscapeKey(): void {
    if (!this.submitting()) {
      this.cancelModal.emit();
    }
  }

  handleCancel(): void {
    if (!this.submitting()) {
      this.cancelModal.emit();
    }
  }

  handleSubmit(): void {
    if (this.submitting()) {
      return;
    }

    const detail = this.caseDetail();
    const currentMode = this.mode();
    const trimmedReason = this.reason().trim();
    const tier = this.approvedTier();
    const scope = this.verifiedScope().trim() || defaultScopeForTier(tier, this.cidaGrade());
    const expiryDate = this.expiresAtDate();

    const error = validateVerificationDecision(
      detail,
      currentMode,
      trimmedReason,
      expiryDate,
      currentMode === 'Approve' ? tier : undefined,
    );
    if (error) {
      this.validationError.set(error);
      return;
    }

    this.validationError.set('');
    this.confirmDecision.emit({
      caseId: detail.id,
      decision: mapModeToTargetState(currentMode),
      reason: trimmedReason,
      expectedRowVersion: detail.rowVersion,
      verifiedScope: currentMode === 'Approve' ? scope : undefined,
      expiresAtUtc: currentMode === 'Approve' && tier === 'CidaVerified' ? `${expiryDate}T23:59:59Z` : undefined,
      approvedTier: currentMode === 'Approve' ? tier : undefined,
      cidaGrade: currentMode === 'Approve' && tier === 'CidaVerified' ? this.cidaGrade().trim() || undefined : undefined,
      cidaRegNo: currentMode === 'Approve' && tier === 'CidaVerified' ? this.cidaRegNo().trim() || undefined : undefined,
      cidaSpecialty: currentMode === 'Approve' && tier === 'CidaVerified' ? this.cidaSpecialty().trim() || undefined : undefined,
      cidaExpiresAt: currentMode === 'Approve' && tier === 'CidaVerified' ? expiryDate : undefined,
    });
  }
}
