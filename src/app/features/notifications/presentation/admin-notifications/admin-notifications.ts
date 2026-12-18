import { Component, DestroyRef, HostListener, OnInit, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { HasUnsavedChanges } from '../../../../core/guards/unsaved-changes.guard';
import { AdminLiveSyncService } from '../../../../core/services/admin-live-sync.service';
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
  host: {
    '(document:click)': 'store.inboxFilterOpen.set(false)',
  },
  templateUrl: './admin-notifications.html',
  styleUrl: './admin-notifications.scss',
})
export class AdminNotificationsComponent implements OnInit, HasUnsavedChanges {
  readonly store = inject(NotificationsStore);
  private readonly liveSync = inject(AdminLiveSyncService);
  private readonly destroyRef = inject(DestroyRef);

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
    this.liveSync.watch(
      () => {
        if (!this.store.composeMode() && !this.store.formDirty()) {
          this.store.load(true);
        }
      },
      20000,
      this.destroyRef,
      ['notifications', 'verification'],
    );
  }

  @HostListener('document:keydown.escape')
  onEscapeKey(): void {
    if (this.store.inboxFilterOpen()) {
      this.store.inboxFilterOpen.set(false);
    }
  }

  toggleInboxFilter(event: Event): void {
    event.stopPropagation();
    this.store.inboxFilterOpen.update((open) => !open);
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
