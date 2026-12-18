import { Injectable, computed, inject, signal } from '@angular/core';
import {
  AdminAuditEvent,
  AdminAuditEventDetail,
  AuditCategoryTab,
  AuditOutcome,
  AuditPageResult,
  buildSafeAuditCsv,
} from '../domain/audit.models';
import { AUDIT_REPOSITORY } from '../domain/audit.repository';

@Injectable()
export class AuditStore {
  private readonly repo = inject(AUDIT_REPOSITORY);

  readonly loading = signal(false);
  readonly error = signal('');
  readonly detailLoading = signal(false);
  readonly detailError = signal('');

  readonly categoryTab = signal<AuditCategoryTab>('activity');
  readonly searchQuery = signal('');
  readonly outcomeFilter = signal<'all' | AuditOutcome>('all');
  readonly entityFilter = signal('all');
  readonly dateFrom = signal('');
  readonly dateTo = signal('');
  readonly filterOpen = signal(false);
  readonly page = signal(1);
  readonly pageSize = 5;

  readonly pageResult = signal<AuditPageResult>({
    items: [],
    totalCount: 0,
    page: 1,
    pageSize: 5,
    totalPages: 1,
    hasPrevious: false,
    hasNext: false,
  });

  readonly selectedDetail = signal<AdminAuditEventDetail | null>(null);
  readonly csvMessage = signal('');
  readonly csvError = signal('');
  readonly lastExportedCsv = signal('');

  readonly csvExportAllowed = computed(() => this.repo.isDevCsvExportEnabled());

  readonly activeFilterCount = computed(() => {
    let count = 0;
    if (this.outcomeFilter() !== 'all') count++;
    if (this.entityFilter() !== 'all') count++;
    if (this.dateFrom()) count++;
    if (this.dateTo()) count++;
    return count;
  });

  load(silent = false): void {
    if (!silent) {
      this.loading.set(true);
      this.error.set('');
    }
    this.repo
      .getAuditEvents({
        category: this.categoryTab(),
        search: this.searchQuery(),
        outcome: this.outcomeFilter(),
        entity: this.entityFilter(),
        dateFrom: this.dateFrom() || undefined,
        dateTo: this.dateTo() || undefined,
        page: this.page(),
        pageSize: this.pageSize,
      })
      .subscribe({
        next: (res) => {
          if (!silent || JSON.stringify(this.pageResult()) !== JSON.stringify(res)) {
            this.pageResult.set(res);
          }
          if (!silent) {
            this.loading.set(false);
          }
        },
        error: (err) => {
          if (!silent) {
            this.error.set(
              err?.problem?.detail ||
                err?.error?.detail ||
                err?.message ||
                'Failed to load immutable audit events.',
            );
            this.loading.set(false);
          }
        },
      });
  }

  switchTab(tab: AuditCategoryTab): void {
    if (this.categoryTab() === tab) return;
    this.categoryTab.set(tab);
    this.page.set(1);
    this.selectedDetail.set(null);
    this.load();
  }

  onSearchChange(query: string): void {
    this.searchQuery.set(query);
    this.page.set(1);
    this.load();
  }

  applyFilters(): void {
    this.page.set(1);
    this.load();
  }

  clearFilters(): void {
    this.outcomeFilter.set('all');
    this.entityFilter.set('all');
    this.dateFrom.set('');
    this.dateTo.set('');
    this.page.set(1);
    this.load();
  }

  goToPage(nextPage: number): void {
    const clamped = Math.max(1, Math.min(nextPage, this.pageResult().totalPages));
    if (clamped === this.page()) return;
    this.page.set(clamped);
    this.load();
  }

  inspectEvent(event: AdminAuditEvent): void {
    this.detailLoading.set(true);
    this.detailError.set('');
    this.repo.getAuditEventDetail(event.id).subscribe({
      next: (detail) => {
        this.selectedDetail.set(detail);
        this.detailLoading.set(false);
      },
      error: (err) => {
        this.detailError.set(
          (err?.problem?.detail || err?.error?.detail || err?.message) ||
            'Unable to load redacted audit event details.',
        );
        this.detailLoading.set(false);
      },
    });
  }

  closeDetail(): void {
    this.selectedDetail.set(null);
    this.detailError.set('');
  }

  exportDevCsv(): void {
    this.csvMessage.set('');
    this.csvError.set('');
    if (!this.repo.isDevCsvExportEnabled()) {
      this.csvError.set(
        'Production CSV export is disabled pending audited server export endpoint (GAP-ADM-08).',
      );
      return;
    }
    const items = this.pageResult().items;
    if (items.length === 0) {
      this.csvError.set('No audit events in the current view to export.');
      return;
    }
    const csv = buildSafeAuditCsv(items);
    this.lastExportedCsv.set(csv);
    this.csvMessage.set(
      `Dev fixture CSV generated cleanly (${items.length} redacted rows, formula-injection neutralized).`,
    );

    if (typeof document !== 'undefined' && typeof Blob !== 'undefined' && typeof URL.createObjectURL === 'function') {
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = `buildzync-audit-${this.categoryTab()}-dev.csv`;
      anchor.click();
      URL.revokeObjectURL(url);
    }
  }
}
