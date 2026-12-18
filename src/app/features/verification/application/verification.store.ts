import { Injectable, computed, inject, isDevMode, signal } from '@angular/core';
import { finalize } from 'rxjs';
import { AccountState, BusinessVerificationState } from '../../../core/models/admin-governance.model';
import { ApiProblemError } from '../../../core/models/problem-details.model';
import { ToastService } from '../../../core/services/toast.service';
import {
  VerificationCaseDetail,
  VerificationChecklistCode,
  VerificationDecisionMode,
  VerificationDecisionRequest,
  VerificationEvidenceFile,
  VerificationEvidencePreviewResult,
  VerificationReviewTab,
  VerificationStatusKpi,
  getRequiredChecklistForTier,
  isDecisionAllowedForState,
} from '../domain/verification.models';
import { VERIFICATION_REPOSITORY } from '../domain/verification.repository';

export interface PreviewDialogState {
  readonly open: boolean;
  readonly loading: boolean;
  readonly caseId: string;
  readonly file: VerificationEvidenceFile | null;
  readonly version: number;
  readonly data: VerificationEvidencePreviewResult | null;
  readonly errorMsg: string;
  readonly errorStatus: number | null;
}

const INITIAL_PREVIEW_STATE: PreviewDialogState = {
  open: false,
  loading: false,
  caseId: '',
  file: null,
  version: 0,
  data: null,
  errorMsg: '',
  errorStatus: null,
};

function sanitizeCsvCell(value: string | number): string {
  const raw = String(value ?? '');
  const formulaSafe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return `"${formulaSafe.replace(/"/g, '""')}"`;
}

/**
 * MVVM ViewModel Store for ADM-SCR-006 (Business Verification & Compliance Queue).
 */
@Injectable()
export class VerificationStore {
  private readonly repository = inject(VERIFICATION_REPOSITORY);
  private readonly toastService = inject(ToastService);

  readonly cases = signal<readonly VerificationCaseDetail[]>([]);
  readonly selectedCaseId = signal<string | null>(null);
  readonly loading = signal(false);
  readonly loadError = signal('');
  readonly actionError = signal('');
  readonly feedbackBanner = signal('');

  readonly searchQuery = signal('');
  readonly stateFilter = signal<'ALL' | BusinessVerificationState>('ALL');
  readonly accountFilter = signal<'ALL' | AccountState>('ALL');
  readonly reviewTab = signal<VerificationReviewTab>('overview');

  readonly checklistUpdatingCode = signal<VerificationChecklistCode | null>(null);
  readonly decisionSubmitting = signal(false);
  readonly landingVisibilitySaving = signal(false);
  readonly decisionError = signal('');
  readonly activeDecisionModal = signal<VerificationDecisionMode | null>(null);
  readonly previewState = signal<PreviewDialogState>(INITIAL_PREVIEW_STATE);

  readonly canExportLocally = isDevMode();

  readonly activeFilterCount = computed(
    () => (this.stateFilter() !== 'ALL' ? 1 : 0) + (this.accountFilter() !== 'ALL' ? 1 : 0),
  );

  readonly statusKpis = computed<readonly VerificationStatusKpi[]>(() => {
    const items = this.cases();
    const countOf = (st: BusinessVerificationState) =>
      items.filter((item) => item.verificationState === st).length;

    return [
      { state: 'Pending Review', label: 'Pending Review', count: countOf('Pending Review'), icon: 'clock', boxClass: 'ap-icon-box--orange' },
      { state: 'Needs Information', label: 'Needs Information', count: countOf('Needs Information'), icon: 'file', boxClass: 'ap-icon-box--blue' },
      { state: 'Verified', label: 'Verified', count: countOf('Verified'), icon: 'check', boxClass: 'ap-icon-box--green' },
      { state: 'Rejected', label: 'Rejected', count: countOf('Rejected'), icon: 'x', boxClass: 'ap-icon-box--red' },
      { state: 'Expired', label: 'Expired', count: countOf('Expired'), icon: 'clock', boxClass: 'ap-icon-box--purple' },
      { state: 'Revoked', label: 'Revoked', count: countOf('Revoked'), icon: 'alert', boxClass: 'ap-icon-box--red' },
      { state: 'Appealed', label: 'Appealed', count: countOf('Appealed'), icon: 'shield', boxClass: 'ap-icon-box--purple' },
    ];
  });

  readonly filteredCases = computed<readonly VerificationCaseDetail[]>(() => {
    const sf = this.stateFilter();
    const af = this.accountFilter();
    const q = this.searchQuery().trim().toLowerCase();

    return this.cases().filter((item) => {
      if (sf !== 'ALL' && item.verificationState !== sf) {
        return false;
      }
      if (af !== 'ALL' && item.accountState !== af) {
        return false;
      }
      if (!q) {
        return true;
      }
      return (
        item.id.toLowerCase().includes(q) ||
        item.companyName.toLowerCase().includes(q) ||
        item.applicantName.toLowerCase().includes(q) ||
        item.businessRegNo.toLowerCase().includes(q)
      );
    });
  });

  readonly selectedCase = computed<VerificationCaseDetail | null>(
    () => this.cases().find((item) => item.id === this.selectedCaseId()) ?? null,
  );

  readonly checklistProgress = computed(() => {
    const current = this.selectedCase();
    if (!current) {
      return { completed: 0, total: 0, remaining: 0, allComplete: false, canApproveTier: false };
    }
    const total = current.checklist.length;
    const completed = current.checklist.filter((c) => c.checked).length;
    const tier1Req = getRequiredChecklistForTier(current.checklist, 'IdentityVerified');
    const tier1Ready = tier1Req.length > 0 && tier1Req.every((c) => c.checked);
    return {
      completed,
      total,
      remaining: total - completed,
      allComplete: total > 0 && completed === total,
      canApproveTier: (total > 0 && completed === total) || tier1Ready,
    };
  });

  readonly allowedDecisions = computed(() => {
    const current = this.selectedCase();
    if (!current) {
      return {
        canApprove: false,
        canNeedsInfo: false,
        canReject: false,
        canRevoke: false,
      };
    }
    const st = current.verificationState;
    return {
      canApprove: isDecisionAllowedForState(st, 'Approve'),
      canNeedsInfo: isDecisionAllowedForState(st, 'Needs Information'),
      canReject: isDecisionAllowedForState(st, 'Rejected'),
      canRevoke: isDecisionAllowedForState(st, 'Revoked'),
    };
  });

  loadQueue(silent = false): void {
    if (!silent) {
      this.loading.set(true);
      this.loadError.set('');
    }

    this.repository
      .listCases()
      .pipe(finalize(() => {
        if (!silent) {
          this.loading.set(false);
        }
      }))
      .subscribe({
        next: (rows) => {
          if (!silent || JSON.stringify(this.cases()) !== JSON.stringify(rows)) {
            this.cases.set(rows);
          }
        },
        error: (err: unknown) => {
          if (!silent) {
            this.cases.set([]);
            this.loadError.set(
              this.extractProblemMessage(err, 'Unable to load business verification queue.'),
            );
          }
        },
      });
  }

  toggleStatusKpi(state: BusinessVerificationState): void {
    this.stateFilter.set(this.stateFilter() === state ? 'ALL' : state);
  }

  clearFilters(): void {
    this.searchQuery.set('');
    this.stateFilter.set('ALL');
    this.accountFilter.set('ALL');
  }

  openCase(caseId: string): void {
    this.selectedCaseId.set(caseId);
    this.reviewTab.set('overview');
    this.actionError.set('');
    this.feedbackBanner.set('');
  }

  closeCase(): void {
    this.selectedCaseId.set(null);
    this.actionError.set('');
    this.feedbackBanner.set('');
  }

  toggleChecklistItem(
    caseDetail: VerificationCaseDetail,
    code: VerificationChecklistCode,
    checked: boolean,
    notes: string,
  ): void {
    if (this.checklistUpdatingCode()) {
      return;
    }

    this.actionError.set('');
    this.checklistUpdatingCode.set(code);

    this.repository
      .updateChecklistItem({
        caseId: caseDetail.id,
        code,
        checked,
        notes,
        expectedRowVersion: caseDetail.rowVersion,
      })
      .pipe(finalize(() => this.checklistUpdatingCode.set(null)))
      .subscribe({
        next: (updated) => {
          this.replaceCase(updated);
        },
        error: (err: unknown) => {
          this.actionError.set(
            this.extractProblemMessage(err, 'Unable to update compliance checklist item.'),
          );
        },
      });
  }

  openDecisionModal(mode: VerificationDecisionMode): void {
    this.decisionError.set('');
    this.activeDecisionModal.set(mode);
  }

  closeDecisionModal(): void {
    if (this.decisionSubmitting()) {
      return;
    }
    this.decisionError.set('');
    this.activeDecisionModal.set(null);
  }

  submitDecision(request: VerificationDecisionRequest): void {
    if (this.decisionSubmitting()) {
      return;
    }

    this.decisionError.set('');
    this.actionError.set('');
    this.decisionSubmitting.set(true);

    this.repository
      .submitDecision(request)
      .pipe(finalize(() => this.decisionSubmitting.set(false)))
      .subscribe({
        next: (updated) => {
          this.replaceCase(updated);
          this.activeDecisionModal.set(null);
          this.feedbackBanner.set(
            `Verification status updated to ${updated.verificationState} (Case v${updated.rowVersion}).`,
          );
          this.toastService.show(
            'Verification Decision Recorded',
            `${updated.companyName} set to ${updated.verificationState}.`,
            'success',
          );
        },
        error: (err: unknown) => {
          this.decisionError.set(
            this.extractProblemMessage(err, 'Failed to record verification decision.'),
          );
        },
      });
  }

  openEvidencePreview(caseId: string, file: VerificationEvidenceFile, version: number): void {
    this.previewState.set({
      open: true,
      loading: true,
      caseId,
      file,
      version,
      data: null,
      errorMsg: '',
      errorStatus: null,
    });

    this.repository
      .loadEvidencePreview(caseId, file.fileId)
      .pipe(
        finalize(() =>
          this.previewState.update((prev) => ({
            ...prev,
            loading: false,
          })),
        ),
      )
      .subscribe({
        next: (result) => {
          this.previewState.update((prev) => ({
            ...prev,
            loading: false,
            data: result,
            errorMsg: '',
            errorStatus: null,
          }));
        },
        error: (err: unknown) => {
          const status = err instanceof ApiProblemError ? err.problem.status : 500;
          this.previewState.update((prev) => ({
            ...prev,
            loading: false,
            data: null,
            errorStatus: status,
            errorMsg: this.extractProblemMessage(err, 'Unable to load evidence document preview.'),
          }));
        },
      });
  }

  retryEvidencePreview(): void {
    const current = this.previewState();
    if (!current.open || !current.file || !current.caseId) {
      return;
    }
    this.openEvidencePreview(current.caseId, current.file, current.version);
  }

  closeEvidencePreview(): void {
    this.previewState.set(INITIAL_PREVIEW_STATE);
  }

  toggleSelectedLandingVisibility(): void {
    const selected = this.selectedCase();
    if (!selected || this.landingVisibilitySaving() || !this.repository.setLandingVisibility) {
      return;
    }
    if (selected.verificationState !== 'Verified' && !selected.featuredOnLanding) {
      this.actionError.set('Approve firm verification before featuring it on the public Landing Page.');
      return;
    }

    const nextFeatured = !selected.featuredOnLanding;
    this.landingVisibilitySaving.set(true);
    this.actionError.set('');

    this.repository
      .setLandingVisibility(selected.orgId, nextFeatured)
      .pipe(finalize(() => this.landingVisibilitySaving.set(false)))
      .subscribe({
        next: (res) => {
          this.cases.update((items) =>
            items.map((item) =>
              item.orgId === res.orgId ? { ...item, featuredOnLanding: res.featuredOnLanding } : item,
            ),
          );
          const label = res.featuredOnLanding ? 'Shown on Landing Page' : 'Hidden from Landing Page';
          this.feedbackBanner.set(`${selected.companyName} is now ${label}.`);
          this.toastService.show('Landing Showcase Updated', `${selected.companyName}: ${label}.`, 'success');
        },
        error: (err: unknown) => {
          this.actionError.set(
            this.extractProblemMessage(err, 'Unable to update public Landing Page visibility.'),
          );
        },
      });
  }

  exportQueueCsv(): string | null {
    if (!this.canExportLocally) {
      this.actionError.set(
        'Production CSV export is disabled pending Dev2 server-side export and audit endpoint approval (GAP-ADM-02 / ADM-EXP-01).',
      );
      return null;
    }

    const headers = [
      'Case ID',
      'Company Name',
      'BRN',
      'CIDA Grade',
      'Verification State',
      'Account State',
      'Evidence Version',
      'Submitted At UTC',
    ];
    const rows = this.filteredCases().map((item) => [
      item.id,
      item.companyName,
      item.businessRegNo,
      item.cidaGrade,
      item.verificationState,
      item.accountState,
      `v${item.currentEvidenceVersion}`,
      item.submittedAtUtc,
    ]);
    const csv = [
      headers.map(sanitizeCsvCell).join(','),
      ...rows.map((row) => row.map(sanitizeCsvCell).join(',')),
    ].join('\n');

    if (typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function') {
      const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = 'buildzync-verification-queue.csv';
      anchor.click();
      URL.revokeObjectURL(url);
    }

    this.toastService.show(
      'Queue Exported (Dev Fixture)',
      `${rows.length} verification case(s) exported to CSV.`,
      'info',
    );
    return csv;
  }

  private replaceCase(updated: VerificationCaseDetail): void {
    this.cases.update((items) =>
      items.map((item) => (item.id === updated.id ? updated : item)),
    );
  }

  private extractProblemMessage(err: unknown, fallback: string): string {
    if (err instanceof ApiProblemError) {
      return err.problem.detail || err.problem.title || fallback;
    }
    return fallback;
  }
}
