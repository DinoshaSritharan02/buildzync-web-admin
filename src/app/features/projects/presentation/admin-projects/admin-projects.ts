import { Component, DestroyRef, OnInit, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AdminProjectLifecycleStatus } from '../../../../core/models/admin-governance.model';
import { AdminLiveSyncService } from '../../../../core/services/admin-live-sync.service';
import { BzIconComponent } from '../../../../shared/components/bz-icon/bz-icon';
import { EmptyStateComponent } from '../../../../shared/components/empty-state/empty-state';
import { StatusBadgeComponent } from '../../../../shared/components/status-badge/status-badge';
import { ProjectsStore } from '../../application/projects.store';
import {
  AdminProjectLifecycleFilter,
  AdminProjectListItem,
  formatProjectDate,
} from '../../domain/projects.models';

const PROJECT_COVER_IMAGES: readonly string[] = [
  '/assets/images/projects/hero_villa.png',
  '/assets/images/projects/portfolio_1.png',
  '/assets/images/projects/portfolio_2.png',
  '/assets/images/projects/portfolio_3.png',
  '/assets/images/projects/interior_thumb.png',
  '/assets/images/projects/skyline_thumb.png',
  '/assets/images/projects/hero_architecture.jpg',
  '/assets/images/projects/hero_studio.jpg',
];

const CATEGORY_COVER_POOLS: readonly { match: string; images: readonly string[] }[] = [
  {
    match: 'commercial',
    images: [
      '/assets/images/projects/skyline_thumb.png',
      '/assets/images/projects/portfolio_2.png',
      '/assets/images/projects/hero_architecture.jpg',
    ],
  },
  {
    match: 'interior',
    images: [
      '/assets/images/projects/interior_thumb.png',
      '/assets/images/projects/hero_studio.jpg',
      '/assets/images/projects/portfolio_3.png',
    ],
  },
  {
    match: 'villa',
    images: [
      '/assets/images/projects/hero_villa.png',
      '/assets/images/projects/portfolio_1.png',
      '/assets/images/projects/portfolio_3.png',
      '/assets/images/projects/hero_architecture.jpg',
      '/assets/images/projects/portfolio_2.png',
      '/assets/images/projects/hero_studio.jpg',
    ],
  },
  {
    match: 'residential',
    images: [
      '/assets/images/projects/portfolio_1.png',
      '/assets/images/projects/hero_villa.png',
      '/assets/images/projects/interior_thumb.png',
      '/assets/images/projects/portfolio_3.png',
      '/assets/images/projects/hero_studio.jpg',
    ],
  },
];

function hashProjectKey(value: string): number {
  let hash = 0;
  for (let i = 0; i < value.length; i += 1) {
    hash = (hash * 31 + value.charCodeAt(i)) >>> 0;
  }
  return hash;
}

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
  private readonly liveSync = inject(AdminLiveSyncService);
  private readonly destroyRef = inject(DestroyRef);
  governanceReason = '';

  ngOnInit(): void {
    this.store.loadProjects();
    this.liveSync.watch(
      () => this.store.loadProjects(true),
      20000,
      this.destroyRef,
      ['workspace', 'tenders', 'agreements'],
    );
  }

  submitHoldProject(): void {
    if (!this.governanceReason.trim()) {
      return;
    }
    this.store.holdProject(this.governanceReason);
    this.governanceReason = '';
  }

  submitResumeProject(): void {
    if (!this.governanceReason.trim()) {
      return;
    }
    this.store.resumeProject(this.governanceReason);
    this.governanceReason = '';
  }

  originLabel(originType: 'OwnerTender' | 'ContractorPrivate'): string {
    return originType === 'OwnerTender' ? 'Owner Tender' : 'Contractor Initiated';
  }

  iconToneClass(status: AdminProjectLifecycleStatus): string {
    switch (status) {
      case 'Active':
        return 'ap-icon-box--green';
      case 'Completed':
        return 'ap-icon-box--blue';
      case 'Tendering':
        return 'ap-icon-box--orange';
      case 'OnHold':
      case 'Draft':
      default:
        return 'ap-icon-box--purple';
    }
  }

  formatDate(isoUtc: string | null | undefined): string {
    return formatProjectDate(isoUtc);
  }

  /**
   * Returns a curated showcase cover image without accessing restricted tenant sitePhotos
   * (preserves ADM-PRIV-01 metadata-only isolation).
   */
  coverImageFor(project: Pick<AdminProjectListItem, 'projectId' | 'categoryLabel'>): string {
    const category = (project.categoryLabel || '').toLowerCase();
    const matched = CATEGORY_COVER_POOLS.find((entry) => category.includes(entry.match));
    const pool = matched ? matched.images : PROJECT_COVER_IMAGES;
    return pool[hashProjectKey(project.projectId) % pool.length];
  }
}
