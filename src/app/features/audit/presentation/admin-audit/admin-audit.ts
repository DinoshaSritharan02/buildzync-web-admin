import { Component, OnInit, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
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
  templateUrl: './admin-audit.html',
  styleUrl: './admin-audit.scss',
})
export class AdminAuditComponent implements OnInit {
  readonly store = inject(AuditStore);
  readonly formatDt = formatAdminDateTime;

  readonly entities: readonly string[] = [
    'all',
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

  ngOnInit(): void {
    this.store.load();
  }
}
