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

  readonly verifiedScope = signal<string>(DEFAULT_VERIFICATION_SCOPE);
  readonly expiresAtDate = signal<string>(defaultExpiryOneYearIsoDate());
  readonly minExpiryDate = minFutureIsoDate();
  readonly reason = signal<string>('');
  readonly validationError = signal<string>('');

  readonly modalTitle = computed(() => {
    switch (this.mode()) {
      case 'Approve':
        return 'Approve Business Verification';
      case 'Needs Information':
        return 'Request Additional Information';
      case 'Rejected':
        return 'Reject Business Verification';
      case 'Revoked':
        return 'Revoke Business Verification';
    }
  });

  readonly confirmLabel = computed(() => {
    if (this.submitting()) {
      return 'Submitting...';
    }
    switch (this.mode()) {
      case 'Approve':
        return 'Confirm Approval';
      case 'Needs Information':
        return 'Send Information Request';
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
        return 'Missing Documents / Clarification Instructions';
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
      this.validationError.set('');
      if (currentMode === 'Approve') {
        this.verifiedScope.set(DEFAULT_VERIFICATION_SCOPE);
        if (!this.expiresAtDate()) {
          this.expiresAtDate.set(defaultExpiryOneYearIsoDate());
        }
      }
      queueMicrotask(() => this.reasonField()?.nativeElement.focus());
    });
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
    const scope = this.verifiedScope().trim() || DEFAULT_VERIFICATION_SCOPE;
    const expiryDate = this.expiresAtDate();

    const error = validateVerificationDecision(detail, currentMode, trimmedReason, expiryDate);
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
      expiresAtUtc: currentMode === 'Approve' ? `${expiryDate}T23:59:59Z` : undefined,
    });
  }
}
