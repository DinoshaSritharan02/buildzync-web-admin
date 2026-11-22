import { Component, OnInit, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { HasUnsavedChanges } from '../../../../core/guards/unsaved-changes.guard';
import { formatAdminDateTime } from '../../../../core/utils/admin-formatters';
import { BzIconComponent } from '../../../../shared/components/bz-icon/bz-icon';
import { ConfirmModalComponent } from '../../../../shared/components/confirm-modal/confirm-modal';
import { EmptyStateComponent } from '../../../../shared/components/empty-state/empty-state';
import { StatusBadgeComponent } from '../../../../shared/components/status-badge/status-badge';
import { NotificationsStore } from '../../application/notifications.store';
import { NotificationCategory } from '../../domain/notifications.models';

@Component({
  selector: 'app-admin-notifications',
  standalone: true,
  imports: [
    FormsModule,
    BzIconComponent,
    StatusBadgeComponent,
    EmptyStateComponent,
    ConfirmModalComponent,
  ],
  providers: [NotificationsStore],
  templateUrl: './admin-notifications.html',
  styleUrl: './admin-notifications.scss',
})
export class AdminNotificationsComponent implements OnInit, HasUnsavedChanges {
  readonly store = inject(NotificationsStore);

  readonly categories: readonly ('all' | NotificationCategory)[] = [
    'all',
    'Finance',
    'Verification',
    'Tender',
    'Governance',
    'System',
  ];

  readonly formatDt = formatAdminDateTime;

  ngOnInit(): void {
    this.store.load();
  }

  canDeactivate(): boolean | Promise<boolean> {
    return this.store.canDeactivate();
  }

  tabTitle(): string {
    switch (this.store.activeTab()) {
      case 'announcements':
        return 'Announcements';
      case 'delivery':
        return 'Delivery Health';
      default:
        return 'Platform Inbox';
    }
  }
}
