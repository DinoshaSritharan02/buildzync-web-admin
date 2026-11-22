import { Component, HostListener, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AdminProjectLifecycleStatus } from '../../../../core/models/admin-governance.model';
import { BzIconComponent } from '../../../../shared/components/bz-icon/bz-icon';
import { EmptyStateComponent } from '../../../../shared/components/empty-state/empty-state';
import { StatusBadgeComponent } from '../../../../shared/components/status-badge/status-badge';
import { ProjectsStore } from '../../application/projects.store';
import {
  AdminProjectLifecycleFilter,
  formatProjectDate,
} from '../../domain/projects.models';

const LIFECYCLE_TABS: readonly { key: AdminProjectLifecycleFilter; label: string }[] = [
  { key: 'ALL', label: 'All Projects' },
  { key: 'Draft', label: 'Draft' },
  { key: 'Tendering', label: 'Tendering' },
  { key: 'Active', label: 'Active' },
  { key: 'OnHold', label: 'On Hold' },
  { key: 'Completed', label: 'Completed' },
];

@Component({
  selector: 'app-admin-projects',
  standalone: true,
  imports: [FormsModule, BzIconComponent, StatusBadgeComponent, EmptyStateComponent],
  providers: [ProjectsStore],
  templateUrl: './admin-projects.html',
  styleUrl: './admin-projects.scss',
})
export class AdminProjectsComponent implements OnInit {
  readonly store = inject(ProjectsStore);

  readonly lifecycleTabs = LIFECYCLE_TABS;
  readonly filterPopoverOpen = signal(false);

  ngOnInit(): void {
    this.store.loadProjects();
  }

  @HostListener('document:keydown.escape')
  onEscapeKey(): void {
    if (this.filterPopoverOpen()) {
      this.filterPopoverOpen.set(false);
    }
  }

  toggleFilterPopover(): void {
    this.filterPopoverOpen.update((open) => !open);
  }

  originLabel(originType: 'OwnerTender' | 'ContractorPrivate'): string {
    return originType === 'OwnerTender' ? 'Owner Tender' : 'Contractor Initiated';
  }

  lifecycleBadgeLabel(status: AdminProjectLifecycleStatus): string {
    return status === 'OnHold' ? 'On Hold' : status;
  }

  formatDate(isoUtc: string | null | undefined): string {
    return formatProjectDate(isoUtc);
  }
}
