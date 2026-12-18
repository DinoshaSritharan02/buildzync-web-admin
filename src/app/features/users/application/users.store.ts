import { DestroyRef, Injectable, computed, inject, isDevMode, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Subject, debounceTime, distinctUntilChanged, finalize } from 'rxjs';
import { PaginatedResult } from '../../../core/models/admin-pagination.model';
import { ApiProblemError } from '../../../core/models/problem-details.model';
import { AdminSessionService } from '../../../core/services/admin-session.service';
import { ToastService } from '../../../core/services/toast.service';
import {
  AdminDirectoryUser,
  AdminDirectoryUserDetail,
  AdminReactivateUserRequest,
  AdminSuspendUserRequest,
  AdminUserRoleFilter,
  AdminUserSortField,
  AdminUserStateFilter,
  AdminUsersSummaryCounts,
  formatAdminRoleLabel,
  isContractorManagedStaff,
} from '../domain/users.models';
import { USERS_REPOSITORY } from '../domain/users.repository';

export type UserRestrictionModalMode = 'suspend' | 'reactivate';

const EMPTY_PAGE: PaginatedResult<AdminDirectoryUser> = {
  items: [],
  totalCount: 0,
  page: 1,
  pageSize: 6,
  totalPages: 1,
  hasPrevious: false,
  hasNext: false,
};

const EMPTY_COUNTS: AdminUsersSummaryCounts = {
  total: 0,
  owners: 0,
  contractors: 0,
  staff: 0,
  active: 0,
  pending: 0,
  suspended: 0,
};

function sanitizeCsvCell(value: string | number): string {
  const raw = String(value ?? '');
  const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return `"${safe.replace(/"/g, '""')}"`;
}

/**
 * Signal-based MVVM ViewModel Store for ADM-SCR-004 (Users & Organisations Directory).
 */
@Injectable()
export class UsersStore {
  private readonly repository = inject(USERS_REPOSITORY);
  private readonly sessionService = inject(AdminSessionService);
  private readonly toastService = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly searchTerms$ = new Subject<string>();

  readonly searchQuery = signal('');
  readonly roleFilter = signal<AdminUserRoleFilter>('ALL');
  readonly stateFilter = signal<AdminUserStateFilter>('ALL');
  readonly sortBy = signal<AdminUserSortField>('registeredAtDesc');
  readonly page = signal(1);
  readonly pageSize = signal(6);

  readonly loading = signal(false);
  readonly loadError = signal('');
  readonly pageResult = signal<PaginatedResult<AdminDirectoryUser>>(EMPTY_PAGE);
  readonly counts = signal<AdminUsersSummaryCounts>(EMPTY_COUNTS);

  readonly selectedUserId = signal<string | null>(null);
  readonly detailLoading = signal(false);
  readonly detailError = signal('');
  readonly detailErrorStatus = signal<number | null>(null);
  readonly selectedDetail = signal<AdminDirectoryUserDetail | null>(null);

  readonly modalMode = signal<UserRestrictionModalMode | null>(null);
  readonly mutationSubmitting = signal(false);
  readonly landingVisibilitySaving = signal(false);
  readonly mutationError = signal('');
  readonly feedbackBanner = signal('');

  readonly canExportLocally = isDevMode();

  readonly activeFilterCount = computed(
    () => (this.roleFilter() !== 'ALL' ? 1 : 0) + (this.stateFilter() !== 'ALL' ? 1 : 0),
  );

  readonly currentActorAdminId = computed(
    () => this.sessionService.session()?.userId ?? null,
  );

  readonly canActAsAdmin = computed(() => this.sessionService.hasPrivilegedAccess());

  constructor() {
    this.searchTerms$
      .pipe(debounceTime(250), distinctUntilChanged(), takeUntilDestroyed(this.destroyRef))
      .subscribe((term) => {
        this.searchQuery.set(term);
        this.page.set(1);
        this.loadDirectory();
      });
  }

  loadDirectory(silent = false): void {
    if (!silent) {
      this.loading.set(true);
      this.loadError.set('');
    }

    this.repository
      .queryUsers({
        search: this.searchQuery(),
        roleFilter: this.roleFilter(),
        stateFilter: this.stateFilter(),
        sortBy: this.sortBy(),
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
          this.page.set(response.pageResult.page);
        },
        error: (err: unknown) => {
          this.pageResult.set(EMPTY_PAGE);
          this.loadError.set(
            this.extractProblemMessage(err, 'Unable to load platform user directory.'),
          );
        },
      });
  }

  onSearchInput(term: string): void {
    this.searchQuery.set(term);
    this.searchTerms$.next(term);
  }

  applySearchImmediately(): void {
    this.page.set(1);
    this.loadDirectory();
  }

  setRoleFilter(role: AdminUserRoleFilter): void {
    this.roleFilter.set(role);
    this.page.set(1);
    this.loadDirectory();
  }

  setStateFilter(state: AdminUserStateFilter): void {
    this.stateFilter.set(state);
    this.page.set(1);
    this.loadDirectory();
  }

  setSortBy(sortBy: AdminUserSortField): void {
    this.sortBy.set(sortBy);
    this.page.set(1);
    this.loadDirectory();
  }

  clearFilters(): void {
    this.searchQuery.set('');
    this.roleFilter.set('ALL');
    this.stateFilter.set('ALL');
    this.sortBy.set('registeredAtDesc');
    this.page.set(1);
    this.loadDirectory();
  }

  goToPage(nextPage: number): void {
    const current = this.pageResult();
    if (nextPage < 1 || nextPage > current.totalPages || nextPage === current.page) {
      return;
    }
    this.page.set(nextPage);
    this.loadDirectory();
  }

  openUser(userId: string): void {
    this.selectedUserId.set(userId);
    this.selectedDetail.set(null);
    this.detailError.set('');
    this.detailErrorStatus.set(null);
    this.feedbackBanner.set('');
    this.loadSelectedDetail(userId);
  }

  reloadSelectedUser(): void {
    const id = this.selectedUserId();
    if (id) {
      this.loadSelectedDetail(id);
    }
  }

  closeUser(): void {
    this.selectedUserId.set(null);
    this.selectedDetail.set(null);
    this.detailError.set('');
    this.detailErrorStatus.set(null);
    this.modalMode.set(null);
    this.mutationError.set('');
  }

  openRestrictionModal(mode: UserRestrictionModalMode): void {
    const selectedUser = this.selectedDetail()?.user;
    if (selectedUser && isContractorManagedStaff(selectedUser.category)) {
      this.mutationError.set(
        'Site Supervisor accounts are managed exclusively by their Contractor Organisation (Contractor PM).',
      );
      return;
    }
    this.mutationError.set('');
    this.modalMode.set(mode);
  }

  closeRestrictionModal(): void {
    if (this.mutationSubmitting()) {
      return;
    }
    this.mutationError.set('');
    this.modalMode.set(null);
  }

  submitSuspend(request: AdminSuspendUserRequest): void {
    if (this.mutationSubmitting()) {
      return;
    }
    if (!this.canActAsAdmin()) {
      this.mutationError.set('MFA-verified Platform Admin session required for account suspension.');
      return;
    }
    const selectedUser = this.selectedDetail()?.user;
    if (selectedUser && isContractorManagedStaff(selectedUser.category)) {
      this.mutationError.set(
        'Site Supervisor accounts are managed exclusively by their Contractor Organisation (Contractor PM).',
      );
      return;
    }

    this.mutationError.set('');
    this.mutationSubmitting.set(true);

    this.repository
      .suspendUser(request)
      .pipe(finalize(() => this.mutationSubmitting.set(false)))
      .subscribe({
        next: (detail) => {
          this.selectedDetail.set(detail);
          this.modalMode.set(null);
          const suffix = this.canExportLocally
            ? ' (Development fixture simulation — authoritative session revocation requires Dev1/Dev2 backend).'
            : '';
          this.feedbackBanner.set(
            `${detail.user.displayName} suspended (Token v${detail.user.tokenVersion}).${suffix}`,
          );
          this.toastService.show(
            'Account Suspended',
            `${detail.user.displayName} set to Suspended.`,
            'warning',
          );
          this.loadDirectory();
        },
        error: (err: unknown) => {
          this.mutationError.set(
            this.extractProblemMessage(err, 'Unable to suspend user account.'),
          );
        },
      });
  }

  submitReactivate(request: AdminReactivateUserRequest): void {
    if (this.mutationSubmitting()) {
      return;
    }
    if (!this.canActAsAdmin()) {
      this.mutationError.set('MFA-verified Platform Admin session required for account reactivation.');
      return;
    }
    const selectedUser = this.selectedDetail()?.user;
    if (selectedUser && isContractorManagedStaff(selectedUser.category)) {
      this.mutationError.set(
        'Site Supervisor accounts are managed exclusively by their Contractor Organisation (Contractor PM).',
      );
      return;
    }

    this.mutationError.set('');
    this.mutationSubmitting.set(true);

    this.repository
      .reactivateUser(request)
      .pipe(finalize(() => this.mutationSubmitting.set(false)))
      .subscribe({
        next: (detail) => {
          this.selectedDetail.set(detail);
          this.modalMode.set(null);
          const suffix = this.canExportLocally
            ? ' (Development fixture simulation — company verification remains independent).'
            : '';
          this.feedbackBanner.set(`${detail.user.displayName} reactivated.${suffix}`);
          this.toastService.show(
            'Account Reactivated',
            `${detail.user.displayName} restored to Active.`,
            'success',
          );
          this.loadDirectory();
        },
        error: (err: unknown) => {
          this.mutationError.set(
            this.extractProblemMessage(err, 'Unable to reactivate user account.'),
          );
        },
      });
  }

  toggleOrganisationLandingVisibility(): void {
    const detail = this.selectedDetail();
    const org = detail?.organisation;
    if (!detail || !org || this.landingVisibilitySaving() || !this.repository.setLandingVisibility) {
      return;
    }
    if (org.verificationState !== 'Verified' && !org.featuredOnLanding) {
      this.toastService.show(
        'Verification Required',
        'Only Verified contractor firms can be featured on the public Landing Page.',
        'warning',
      );
      return;
    }

    const nextFeatured = !org.featuredOnLanding;
    this.landingVisibilitySaving.set(true);
    this.feedbackBanner.set('');

    this.repository
      .setLandingVisibility(org.orgId, nextFeatured)
      .pipe(finalize(() => this.landingVisibilitySaving.set(false)))
      .subscribe({
        next: (res) => {
          this.selectedDetail.set({
            ...detail,
            user: {
              ...detail.user,
              organisationFeaturedOnLanding: res.featuredOnLanding,
            },
            organisation: {
              ...org,
              featuredOnLanding: res.featuredOnLanding,
            },
          });
          this.pageResult.update((page) => ({
            ...page,
            items: page.items.map((item) =>
              item.organisationId === org.orgId
                ? { ...item, organisationFeaturedOnLanding: res.featuredOnLanding }
                : item,
            ),
          }));
          const label = res.featuredOnLanding ? 'Featured on Landing Page' : 'Hidden from Landing Page';
          this.feedbackBanner.set(`${org.companyName} is now ${label}.`);
          this.toastService.show('Landing Showcase Updated', `${org.companyName}: ${label}.`, 'success');
        },
        error: (err: unknown) => {
          this.toastService.show(
            'Update Failed',
            this.extractProblemMessage(err, 'Unable to update landing page visibility.'),
            'warning',
          );
        },
      });
  }

  exportDirectoryCsv(): string | null {
    if (!this.canExportLocally) {
      this.loadError.set(
        'Production CSV export is disabled until Dev2 implements audited server-side directory export (GAP-ADM-02).',
      );
      return null;
    }

    const headers = [
      'User ID',
      'Display Name',
      'Account Category',
      'Linked Organisation',
      'Account State',
      'Company Verification State',
      'Token Version',
      'Registered At UTC',
    ];

    const rows = this.pageResult().items.map((u) => [
      u.userId,
      u.displayName,
      formatAdminRoleLabel(u.category),
      u.organisationName ?? 'Independent',
      u.accountState,
      u.organisationVerificationState ?? 'N/A',
      `v${u.tokenVersion}`,
      u.registeredAtUtc,
    ]);

    const csv = [
      headers.map(sanitizeCsvCell).join(','),
      ...rows.map((r) => r.map(sanitizeCsvCell).join(',')),
    ].join('\n');

    if (typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function') {
      const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = 'buildzync-users-directory.csv';
      anchor.click();
      URL.revokeObjectURL(url);
    }

    this.toastService.show(
      'Directory Exported (Dev Fixture)',
      `${rows.length} visible user record(s) exported cleanly.`,
      'info',
    );
    return csv;
  }

  private loadSelectedDetail(userId: string): void {
    this.detailLoading.set(true);
    this.detailError.set('');
    this.detailErrorStatus.set(null);

    this.repository
      .getUserDetail(userId)
      .pipe(finalize(() => this.detailLoading.set(false)))
      .subscribe({
        next: (detail) => this.selectedDetail.set(detail),
        error: (err: unknown) => {
          this.selectedDetail.set(null);
          this.detailErrorStatus.set(err instanceof ApiProblemError ? err.problem.status : 500);
          this.detailError.set(
            this.extractProblemMessage(err, 'Unable to load user directory details.'),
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
