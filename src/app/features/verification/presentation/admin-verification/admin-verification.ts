import { Component, DestroyRef, HostListener, OnInit, effect, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AccountState, BusinessVerificationState } from '../../../../core/models/admin-governance.model';
import { AdminLiveSyncService } from '../../../../core/services/admin-live-sync.service';
import { BzIconComponent } from '../../../../shared/components/bz-icon/bz-icon';
import { EmptyStateComponent } from '../../../../shared/components/empty-state/empty-state';
import { StatusBadgeComponent } from '../../../../shared/components/status-badge/status-badge';
import { VerificationStore } from '../../application/verification.store';
import {
  DEFAULT_VERIFICATION_SCOPE,
  VerificationCaseDetail,
  VerificationChecklistCode,
  VerificationChecklistItem,
  VerificationDecisionRequest,
  VerificationEvidenceFile,
  VerificationEvidenceStatus,
  VerificationTier,
  formatTrustTierLabel,
  formatVerificationDate,
  formatVerificationDateTime,
} from '../../domain/verification.models';
import { VerificationDecisionModalComponent } from '../verification-decision-modal/verification-decision-modal';

const ALL_VERIFICATION_STATES: readonly BusinessVerificationState[] = [
  'Pending Review',
  'Needs Information',
  'Verified',
  'Rejected',
  'Expired',
  'Revoked',
  'Appealed',
];

const ALL_ACCOUNT_STATES: readonly AccountState[] = ['Active', 'Pending', 'Suspended'];

@Component({
  selector: 'app-admin-verification',
  standalone: true,
  imports: [
    FormsModule,
    BzIconComponent,
    StatusBadgeComponent,
    EmptyStateComponent,
    VerificationDecisionModalComponent,
  ],
  providers: [VerificationStore],
  host: {
    '(document:click)': 'filterPopoverOpen.set(false)',
  },
  templateUrl: './admin-verification.html',
  styleUrl: './admin-verification.scss',
})
export class AdminVerificationComponent implements OnInit {
  readonly store = inject(VerificationStore);
  private readonly liveSync = inject(AdminLiveSyncService);
  private readonly destroyRef = inject(DestroyRef);

  readonly verificationStates = ALL_VERIFICATION_STATES;
  readonly accountStates = ALL_ACCOUNT_STATES;
  readonly defaultScopeWording = DEFAULT_VERIFICATION_SCOPE;

  readonly filterPopoverOpen = signal(false);
  readonly policyModalOpen = signal(false);
  readonly previewZoomed = signal(false);
  readonly checklistNotes = signal<Partial<Record<VerificationChecklistCode, string>>>({});

  constructor() {
    effect(() => {
      this.store.selectedCaseId();
      this.checklistNotes.set({});
    });
  }

  ngOnInit(): void {
    this.store.loadQueue();
    this.liveSync.watch(
      () => {
        if (!this.store.previewState().open && !this.policyModalOpen()) {
          this.store.loadQueue(true);
        }
      },
      20000,
      this.destroyRef,
      ['verification'],
    );
  }

  @HostListener('document:keydown.escape')
  onEscapeKey(): void {
    if (this.store.previewState().open) {
      this.closePreview();
      return;
    }
    if (this.policyModalOpen()) {
      this.policyModalOpen.set(false);
      return;
    }
    if (this.filterPopoverOpen()) {
      this.filterPopoverOpen.set(false);
    }
  }

  initials(companyName: string): string {
    const parts = companyName
      .trim()
      .split(/\s+/)
      .filter((p) => p.length > 0 && !p.startsWith('('));
    if (parts.length === 0) {
      return 'BZ';
    }
    if (parts.length === 1) {
      return parts[0].slice(0, 2).toUpperCase();
    }
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }

  avatarToneClass(caseId: string): string {
    const tones = [
      'ap-avatar--orange',
      'ap-avatar--blue',
      'ap-avatar--green',
      'ap-avatar--purple',
      'ap-avatar--red',
    ];
    let hash = 0;
    for (let i = 0; i < caseId.length; i += 1) {
      hash = (hash + caseId.charCodeAt(i)) % tones.length;
    }
    return tones[hash];
  }

  formatDate(isoUtc: string | null | undefined): string {
    return formatVerificationDate(isoUtc);
  }

  formatDateTime(isoUtc: string | null | undefined): string {
    return formatVerificationDateTime(isoUtc);
  }

  formatTierLabel(tier?: VerificationTier, cidaGrade?: string): string {
    return formatTrustTierLabel(tier, cidaGrade);
  }

  tierBadgeClass(tier?: VerificationTier): string {
    if (tier === 'CidaVerified') return 'ap-badge ap-badge--amber';
    if (tier === 'BusinessVerified') return 'ap-badge ap-badge--green';
    if (tier === 'IdentityVerified') return 'ap-badge ap-badge--blue';
    return 'ap-badge ap-badge--slate';
  }

  isImagePreview(fileFormat?: string, mimeType?: string, fileName?: string): boolean {
    if (mimeType?.toLowerCase().startsWith('image/')) return true;
    if (fileFormat?.toUpperCase() === 'IMAGE') return true;
    return /\.(png|jpe?g|webp|gif)$/i.test(fileName ?? '');
  }

  evidenceStatusBadgeClass(status: VerificationEvidenceStatus): string {
    switch (status) {
      case 'Available':
        return 'ap-badge ap-badge--green';
      case 'Unsupported':
        return 'ap-badge ap-badge--amber';
      case 'Missing':
      case 'ExpiredAccess':
      case 'DeniedAccess':
        return 'ap-badge ap-badge--red';
    }
  }

  toggleFilterPopover(event?: Event): void {
    event?.stopPropagation();
    this.filterPopoverOpen.update((open) => !open);
  }

  checklistNoteFor(item: VerificationChecklistItem): string {
    return this.checklistNotes()[item.code] ?? item.notes;
  }

  updateChecklistNote(code: VerificationChecklistCode, notes: string): void {
    this.checklistNotes.update((prev) => ({ ...prev, [code]: notes }));
  }

  saveChecklistNote(caseDetail: VerificationCaseDetail, item: VerificationChecklistItem): void {
    const edited = this.checklistNotes()[item.code];
    if (edited === undefined || edited === item.notes || !item.checked) {
      return;
    }
    this.store.toggleChecklistItem(caseDetail, item.code, item.checked, edited);
  }

  onToggleChecklist(caseDetail: VerificationCaseDetail, item: VerificationChecklistItem): void {
    const nextNotes = this.checklistNoteFor(item);
    this.store.toggleChecklistItem(caseDetail, item.code, !item.checked, nextNotes);
  }

  openPreview(caseId: string, file: VerificationEvidenceFile, version: number): void {
    this.previewZoomed.set(false);
    this.store.openEvidencePreview(caseId, file, version);
  }

  closePreview(): void {
    this.previewZoomed.set(false);
    this.store.closeEvidencePreview();
  }

  togglePreviewZoom(): void {
    this.previewZoomed.update((zoomed) => !zoomed);
  }

  onConfirmDecision(request: VerificationDecisionRequest): void {
    this.store.submitDecision(request);
  }
}
