import { Component, DestroyRef, HostListener, OnInit, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AdminLiveSyncService } from '../../../../core/services/admin-live-sync.service';
import { formatAdminDateTime } from '../../../../core/utils/admin-formatters';
import { BzIconComponent } from '../../../../shared/components/bz-icon/bz-icon';
import { EmptyStateComponent } from '../../../../shared/components/empty-state/empty-state';
import { StatusBadgeComponent } from '../../../../shared/components/status-badge/status-badge';
import { AuditStore } from '../../application/audit.store';

@Component({
  selector: 'app-admin-audit',
  standalone: true,
  imports: [FormsModule, BzIconComponent, StatusBadgeComponent, EmptyStateComponent],
  providers: [AuditStore],
  host: {
    '(document:click)': 'store.filterOpen.set(false)',
  },
  templateUrl: './admin-audit.html',
  styleUrl: './admin-audit.scss',
})
export class AdminAuditComponent implements OnInit {
  readonly store = inject(AuditStore);
  readonly formatDt = formatAdminDateTime;

  readonly entities: readonly string[] = [
    'all',
    'Project',
    'TenderRound',
    'TenderInvitation',
    'Quotation',
    'Agreement',
    'Organisation',
    'VerificationRequest',
    'UserAccount',
    'PlatformAnnouncement',
    'PolicyHelpDoc',
    'AuthSession',
    'BusinessVerification',
    'Announcement',
    'AdminSession',
    'ProjectPrivateThread',
    'ContractorBankSlip',
  ];

  private readonly liveSync = inject(AdminLiveSyncService);
  private readonly destroyRef = inject(DestroyRef);

  ngOnInit(): void {
    this.store.load();
    this.liveSync.watch(
      () => this.store.load(true),
      20000,
      this.destroyRef,
      ['verification', 'workspace', 'tenders', 'agreements', 'notifications', 'contractors'],
    );
  }

  @HostListener('document:keydown.escape')
  onEscapeKey(): void {
    if (this.store.selectedDetail()) {
      this.store.closeDetail();
      return;
    }
    if (this.store.filterOpen()) {
      this.store.filterOpen.set(false);
    }
  }

  toggleFilterPopover(event: Event): void {
    event.stopPropagation();
    this.store.filterOpen.update((open) => !open);
  }
}
