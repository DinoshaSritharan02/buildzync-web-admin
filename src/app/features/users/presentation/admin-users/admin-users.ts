import { Component, DestroyRef, HostListener, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AccountState } from '../../../../core/models/admin-governance.model';
import { AdminLiveSyncService } from '../../../../core/services/admin-live-sync.service';
import { BzIconComponent } from '../../../../shared/components/bz-icon/bz-icon';
import { EmptyStateComponent } from '../../../../shared/components/empty-state/empty-state';
import { StatusBadgeComponent } from '../../../../shared/components/status-badge/status-badge';
import { UsersStore } from '../../application/users.store';
import {
  AdminReactivateUserRequest,
  AdminSuspendUserRequest,
  AdminUserCategory,
  AdminUserRoleFilter,
  AdminUserSortField,
  AdminUserStateFilter,
  formatAdminRoleLabel,
  formatDirectoryDate,
  isContractorManagedStaff,
} from '../../domain/users.models';
import { UserRestrictionModalComponent } from '../user-restriction-modal/user-restriction-modal';

const ROLE_OPTIONS: readonly { key: AdminUserRoleFilter; label: string }[] = [
  { key: 'ALL', label: 'All Roles' },
  { key: 'ProjectOwner', label: 'Project Owner' },
  { key: 'ContractorPM', label: 'Main Contractor' },
  { key: 'STAFF', label: 'Contractor Staff' },
];

const STATE_OPTIONS: readonly { key: AdminUserStateFilter; label: string }[] = [
  { key: 'ALL', label: 'All States' },
  { key: 'Active', label: 'Active' },
  { key: 'Pending', label: 'Pending' },
  { key: 'Suspended', label: 'Suspended' },
  { key: 'Deactivated', label: 'Deactivated' },
];

@Component({
  selector: 'app-admin-users',
  standalone: true,
  imports: [
    FormsModule,
    BzIconComponent,
    StatusBadgeComponent,
    EmptyStateComponent,
    UserRestrictionModalComponent,
  ],
  providers: [UsersStore],
  host: {
    '(document:click)': 'filterPopoverOpen.set(false)',
  },
  templateUrl: './admin-users.html',
  styleUrl: './admin-users.scss',
})
export class AdminUsersComponent implements OnInit {
  readonly store = inject(UsersStore);

  readonly roleOptions = ROLE_OPTIONS;
  readonly stateOptions = STATE_OPTIONS;
  readonly filterPopoverOpen = signal(false);
  private readonly liveSync = inject(AdminLiveSyncService);
  private readonly destroyRef = inject(DestroyRef);

  ngOnInit(): void {
    this.store.loadDirectory();
    this.liveSync.watch(
      () => {
        if (!this.store.modalMode()) {
          this.store.loadDirectory(true);
        }
      },
      20000,
      this.destroyRef,
      ['contractors', 'verification', 'staff', 'notifications'],
    );
  }

  @HostListener('document:keydown.escape')
  onEscapeKey(): void {
    if (this.filterPopoverOpen()) {
      this.filterPopoverOpen.set(false);
    }
  }

  toggleFilterPopover(event?: Event): void {
    event?.stopPropagation();
    this.filterPopoverOpen.update((open) => !open);
  }

  initials(name: string): string {
    const parts = name.trim().split(/\s+/).filter(Boolean);
    if (parts.length === 0) {
      return 'BZ';
    }
    if (parts.length === 1) {
      return parts[0].slice(0, 2).toUpperCase();
    }
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }

  avatarToneClass(userId: string): string {
    const tones = [
      'ap-avatar--blue',
      'ap-avatar--orange',
      'ap-avatar--green',
      'ap-avatar--purple',
      'ap-avatar--red',
    ];
    let hash = 0;
    for (let i = 0; i < userId.length; i += 1) {
      hash = (hash + userId.charCodeAt(i)) % tones.length;
    }
    return tones[hash];
  }

  roleLabel(category: AdminUserCategory): string {
    return formatAdminRoleLabel(category);
  }

  roleBadgeClass(category: AdminUserCategory): string {
    switch (category) {
      case 'ProjectOwner':
        return 'ap-badge ap-badge--blue';
      case 'ContractorPM':
        return 'ap-badge ap-badge--slate';
      case 'SiteSupervisor':
        return 'ap-badge ap-badge--purple';
    }
  }

  formatDate(isoUtc: string | null | undefined): string {
    return formatDirectoryDate(isoUtc);
  }

  isContractorManagedStaff(category: AdminUserCategory): boolean {
    return isContractorManagedStaff(category);
  }

  canSuspendUser(
    accountState: AccountState,
    targetUserId: string,
    category?: AdminUserCategory,
  ): boolean {
    if (!this.store.canActAsAdmin()) {
      return false;
    }
    if (category && isContractorManagedStaff(category)) {
      return false;
    }
    if (accountState === 'Suspended' || accountState === 'Deactivated') {
      return false;
    }
    return this.store.currentActorAdminId() !== targetUserId;
  }

  canReactivateUser(accountState: AccountState, category?: AdminUserCategory): boolean {
    if (category && isContractorManagedStaff(category)) {
      return false;
    }
    return this.store.canActAsAdmin() && accountState === 'Suspended';
  }

  onSortChange(sortBy: AdminUserSortField): void {
    this.store.setSortBy(sortBy);
  }

  onConfirmSuspend(request: AdminSuspendUserRequest): void {
    this.store.submitSuspend(request);
  }

  onConfirmReactivate(request: AdminReactivateUserRequest): void {
    this.store.submitReactivate(request);
  }
}
