import { DestroyRef, Injectable, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Subject, debounceTime, distinctUntilChanged, finalize } from 'rxjs';
import { PaginatedResult } from '../../../core/models/admin-pagination.model';
import { ApiProblemError } from '../../../core/models/problem-details.model';
import {
  AdminProjectDetail,
  AdminProjectLifecycleFilter,
  AdminProjectListItem,
  AdminProjectRegistryCounts,
} from '../domain/projects.models';
import { PROJECTS_REPOSITORY } from '../domain/projects.repository';

export type ProjectDetailTab = 'overview' | 'participants' | 'history';

const EMPTY_PAGE: PaginatedResult<AdminProjectListItem> = {
  items: [],
  totalCount: 0,
  page: 1,
  pageSize: 6,
  totalPages: 1,
  hasPrevious: false,
  hasNext: false,
};

const EMPTY_COUNTS: AdminProjectRegistryCounts = {
  total: 0,
  draft: 0,
  tendering: 0,
  active: 0,
  onHold: 0,
  completed: 0,
};

/**
 * Signal-based MVVM ViewModel Store for ADM-SCR-005 (Projects Oversight — Metadata Only).
 */
@Injectable()
export class ProjectsStore {
  private readonly repository = inject(PROJECTS_REPOSITORY);
  private readonly destroyRef = inject(DestroyRef);
  private readonly searchTerms$ = new Subject<string>();

  readonly searchQuery = signal('');
  readonly lifecycleFilter = signal<AdminProjectLifecycleFilter>('ALL');
  readonly districtFilter = signal('ALL');
  readonly page = signal(1);
  readonly pageSize = signal(6);

  readonly loading = signal(false);
  readonly loadError = signal('');
  readonly pageResult = signal<PaginatedResult<AdminProjectListItem>>(EMPTY_PAGE);
  readonly counts = signal<AdminProjectRegistryCounts>(EMPTY_COUNTS);
  readonly availableDistricts = signal<readonly string[]>([]);

  readonly selectedProjectId = signal<string | null>(null);
  readonly detailTab = signal<ProjectDetailTab>('overview');
  readonly detailLoading = signal(false);
  readonly detailError = signal('');
  readonly detailErrorStatus = signal<number | null>(null);
  readonly selectedProject = signal<AdminProjectDetail | null>(null);
  readonly mutating = signal(false);
  readonly mutationError = signal('');

  readonly activeFilterCount = computed(
    () => (this.lifecycleFilter() !== 'ALL' ? 1 : 0) + (this.districtFilter() !== 'ALL' ? 1 : 0),
  );

  constructor() {
    this.searchTerms$
      .pipe(debounceTime(250), distinctUntilChanged(), takeUntilDestroyed(this.destroyRef))
      .subscribe((term) => {
        this.searchQuery.set(term);
        this.page.set(1);
        this.loadProjects();
      });
  }

  loadProjects(silent = false): void {
    if (!silent) {
      this.loading.set(true);
      this.loadError.set('');
    }

    this.repository
      .queryProjects({
        search: this.searchQuery(),
        lifecycleStatus: this.lifecycleFilter(),
        district: this.districtFilter(),
        page: this.page(),
        pageSize: this.pageSize(),
      })
      .pipe(finalize(() => {
        if (!silent) {
          this.loading.set(false);
        }
      }))
      .subscribe({
        next: (response) => {
          if (!silent || JSON.stringify(this.pageResult()) !== JSON.stringify(response.pageResult)) {
            this.pageResult.set(response.pageResult);
          }
          if (!silent || JSON.stringify(this.counts()) !== JSON.stringify(response.counts)) {
            this.counts.set(response.counts);
          }
          this.availableDistricts.set(response.availableDistricts);
          this.page.set(response.pageResult.page);
        },
        error: (err: unknown) => {
          if (!silent) {
            this.pageResult.set(EMPTY_PAGE);
            this.loadError.set(
              this.extractProblemMessage(err, 'Unable to load project metadata registry.'),
            );
          }
        },
      });
  }

  onSearchInput(term: string): void {
    this.searchQuery.set(term);
    this.searchTerms$.next(term);
  }

  applySearchImmediately(): void {
    this.page.set(1);
    this.loadProjects();
  }

  setLifecycleFilter(status: AdminProjectLifecycleFilter): void {
    this.lifecycleFilter.set(status);
    this.page.set(1);
    this.loadProjects();
  }

  setDistrictFilter(district: string): void {
    this.districtFilter.set(district);
    this.page.set(1);
    this.loadProjects();
  }

  clearFilters(): void {
    this.searchQuery.set('');
    this.lifecycleFilter.set('ALL');
    this.districtFilter.set('ALL');
    this.page.set(1);
    this.loadProjects();
  }

  goToPage(nextPage: number): void {
    const current = this.pageResult();
    if (nextPage < 1 || nextPage > current.totalPages || nextPage === current.page) {
      return;
    }
    this.page.set(nextPage);
    this.loadProjects();
  }

  openProject(projectId: string): void {
    this.selectedProjectId.set(projectId);
    this.detailTab.set('overview');
    this.loadSelectedDetail(projectId);
  }

  reloadSelectedProject(): void {
    const id = this.selectedProjectId();
    if (id) {
      this.loadSelectedDetail(id);
    }
  }

  closeProject(): void {
    this.selectedProjectId.set(null);
    this.selectedProject.set(null);
    this.detailError.set('');
    this.detailErrorStatus.set(null);
    this.mutationError.set('');
  }

  holdProject(reason: string): void {
    const proj = this.selectedProject();
    const cleanReason = reason.trim();
    if (!proj || !cleanReason || this.mutating()) {
      return;
    }
    this.mutating.set(true);
    this.mutationError.set('');
    this.repository
      .holdProject(proj.projectId, {
        reason: cleanReason,
        expectedRowVersion: proj.rowVersion,
      })
      .pipe(finalize(() => this.mutating.set(false)))
      .subscribe({
        next: (updated) => {
          this.selectedProject.set(updated);
          this.loadProjects();
        },
        error: (err: unknown) => {
          this.mutationError.set(
            this.extractProblemMessage(err, 'Unable to place project on hold.'),
          );
        },
      });
  }

  resumeProject(reason: string): void {
    const proj = this.selectedProject();
    const cleanReason = reason.trim();
    if (!proj || !cleanReason || this.mutating()) {
      return;
    }
    this.mutating.set(true);
    this.mutationError.set('');
    this.repository
      .resumeProject(proj.projectId, {
        reason: cleanReason,
        expectedRowVersion: proj.rowVersion,
      })
      .pipe(finalize(() => this.mutating.set(false)))
      .subscribe({
        next: (updated) => {
          this.selectedProject.set(updated);
          this.loadProjects();
        },
        error: (err: unknown) => {
          this.mutationError.set(
            this.extractProblemMessage(err, 'Unable to resume project from hold.'),
          );
        },
      });
  }

  private loadSelectedDetail(projectId: string): void {
    this.detailLoading.set(true);
    this.detailError.set('');
    this.detailErrorStatus.set(null);

    this.repository
      .getProjectDetail(projectId)
      .pipe(finalize(() => this.detailLoading.set(false)))
      .subscribe({
        next: (detail) => this.selectedProject.set(detail),
        error: (err: unknown) => {
          this.selectedProject.set(null);
          this.detailErrorStatus.set(err instanceof ApiProblemError ? err.problem.status : 500);
          this.detailError.set(
            this.extractProblemMessage(err, 'Unable to load project metadata details.'),
          );
        },
      });
  }

  private extractProblemMessage(err: unknown, fallback: string): string {
    if (err instanceof ApiProblemError) {
      return err.problem.detail || err.problem.title || fallback;
    }
    return fallback;
  }
}
