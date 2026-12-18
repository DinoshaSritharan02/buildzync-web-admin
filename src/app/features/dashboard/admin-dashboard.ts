import { Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { finalize } from 'rxjs';
import { DashboardPeriod } from '../../core/models/admin-governance.model';
import { ApiProblemError } from '../../core/models/problem-details.model';
import { ADMIN_GOVERNANCE_GATEWAY } from '../../core/ports/admin-governance.port';
import { AdminLiveSyncService } from '../../core/services/admin-live-sync.service';
import { BzIconComponent } from '../../shared/components/bz-icon/bz-icon';
import { EmptyStateComponent } from '../../shared/components/empty-state/empty-state';
import { KpiCardComponent } from '../../shared/components/kpi-card/kpi-card';
import {
  AdminDashboardAnalytics,
  DashboardRegistrationPoint,
} from './domain/dashboard.models';
import { DASHBOARD_REPOSITORY } from './domain/dashboard.repository';

interface ChartCoordinatePoint extends DashboardRegistrationPoint {
  readonly x: number;
  readonly ownerY: number;
  readonly contractorY: number;
}

interface DonutChartSegment {
  readonly roleLabel: string;
  readonly count: number;
  readonly percentage: number;
  readonly colorHex: string;
  readonly dashArray: string;
  readonly dashOffset: string;
}

@Component({
  selector: 'app-admin-dashboard',
  standalone: true,
  imports: [FormsModule, RouterLink, BzIconComponent, KpiCardComponent, EmptyStateComponent],
  templateUrl: './admin-dashboard.html',
  styleUrl: './admin-dashboard.scss',
})
export class AdminDashboardComponent implements OnInit {
  private readonly dashboardRepo = inject(DASHBOARD_REPOSITORY, { optional: true });
  private readonly legacyGateway = inject(ADMIN_GOVERNANCE_GATEWAY, { optional: true });
  private readonly liveSync = inject(AdminLiveSyncService);
  private readonly destroyRef = inject(DestroyRef);

  readonly period = signal<DashboardPeriod>('30d');
  readonly loading = signal(false);
  readonly errorMsg = signal('');
  readonly summary = signal<AdminDashboardAnalytics | null>(null);
  readonly activePoint = signal<DashboardRegistrationPoint | null>(null);
  readonly activeSegmentLabel = signal<string | null>(null);

  readonly activePointCoords = computed(() => {
    const active = this.activePoint();
    if (!active) {
      return null;
    }
    return this.trendCoordinates().find((pt) => pt.label === active.label) ?? null;
  });

  readonly chartScaleMax = computed(() => {
    const pts = this.summary()?.registrationTrends ?? [];
    const maxVal = pts.reduce(
      (acc, p) => Math.max(acc, p.projectOwners, p.mainContractors),
      0,
    );
    return Math.max(4, Math.ceil(maxVal / 4) * 4);
  });

  readonly gridLines = computed(() => {
    const max = this.chartScaleMax();
    return [0, 0.25, 0.5, 0.75, 1].map((ratio) => ({
      y: Math.round(166 - ratio * 136),
      label: String(Math.round(max * ratio)),
    }));
  });

  readonly trendCoordinates = computed<readonly ChartCoordinatePoint[]>(() => {
    const pts = this.summary()?.registrationTrends ?? [];
    if (pts.length === 0) {
      return [];
    }
    const max = this.chartScaleMax();
    const minX = 68;
    const spanX = 540;
    const stepX = pts.length > 1 ? spanX / (pts.length - 1) : 0;
    const toY = (val: number) => Math.round(166 - (val / max) * 136);

    return pts.map((pt, idx) => ({
      ...pt,
      x: pts.length === 1 ? 338 : Math.round(minX + idx * stepX),
      ownerY: toY(pt.projectOwners),
      contractorY: toY(pt.mainContractors),
    }));
  });

  readonly ownersPath = computed(() =>
    this.buildLinePath(this.trendCoordinates().map((p) => ({ x: p.x, y: p.ownerY }))),
  );

  readonly contractorsPath = computed(() =>
    this.buildLinePath(this.trendCoordinates().map((p) => ({ x: p.x, y: p.contractorY }))),
  );

  readonly ownersArea = computed(() => {
    const coords = this.trendCoordinates();
    if (coords.length < 2) {
      return '';
    }
    return `${this.ownersPath()} L ${coords[coords.length - 1].x} 166 L ${coords[0].x} 166 Z`;
  });

  readonly contractorsArea = computed(() => {
    const coords = this.trendCoordinates();
    if (coords.length < 2) {
      return '';
    }
    return `${this.contractorsPath()} L ${coords[coords.length - 1].x} 166 L ${coords[0].x} 166 Z`;
  });

  readonly distributionTotal = computed(() => {
    const segments = (this.summary()?.roleDistribution ?? []).filter(
      (seg) => seg.categoryKey !== 'SiteSupervisor' && seg.roleLabel !== 'Contractor Site Staff',
    );
    return segments.reduce((sum, seg) => sum + seg.count, 0);
  });

  readonly donutSegments = computed<readonly DonutChartSegment[]>(() => {
    const raw = (this.summary()?.roleDistribution ?? []).filter(
      (seg) => seg.categoryKey !== 'SiteSupervisor' && seg.roleLabel !== 'Contractor Site Staff',
    );
    const total = this.distributionTotal();
    if (total === 0) {
      return [];
    }
    const circumference = 2 * Math.PI * 64;
    let offset = 0;

    return raw.map((seg) => {
      const length = (seg.count / total) * circumference;
      const percentage = Math.round((seg.count / total) * 100);
      const item: DonutChartSegment = {
        roleLabel: seg.roleLabel,
        count: seg.count,
        percentage,
        colorHex: seg.colorHex,
        dashArray: `${length.toFixed(1)} ${circumference.toFixed(1)}`,
        dashOffset: `${(-offset).toFixed(1)}`,
      };
      offset += length;
      return item;
    });
  });

  ngOnInit(): void {
    this.loadDashboard();
    this.liveSync.watch(() => this.loadDashboard(true), 8000, this.destroyRef);
  }

  onPeriodChange(nextPeriod: DashboardPeriod): void {
    this.period.set(nextPeriod);
    this.activePoint.set(null);
    this.loadDashboard();
  }

  formatGrowth(percent: number | null): string {
    if (percent === null || percent === undefined) {
      return '';
    }
    return percent > 0 ? `+${percent}%` : `${percent}%`;
  }

  loadDashboard(silent = false): void {
    if (!silent) {
      this.loading.set(true);
      this.errorMsg.set('');
    }

    if (this.dashboardRepo) {
      this.dashboardRepo
        .getAnalytics(this.period())
        .pipe(finalize(() => this.loading.set(false)))
        .subscribe({
          next: (data) => {
            this.summary.set(data);
            const last = data.registrationTrends[data.registrationTrends.length - 1] ?? null;
            this.activePoint.set(last);
          },
          error: (err: unknown) => this.handleLoadError(err),
        });
      return;
    }

    if (this.legacyGateway) {
      this.legacyGateway
        .getDashboardSummary(this.period())
        .pipe(finalize(() => this.loading.set(false)))
        .subscribe({
          next: (legacy) => {
            this.summary.set({
              period: legacy.period,
              totalNonAdminUsers: legacy.totalNonAdminUsers,
              totalProjectsCount: legacy.totalProjectsCount,
              pendingVerificationCount: legacy.pendingVerificationCount,
              unreadNotificationsCount: legacy.unreadNotificationsCount,
              userGrowthPercent:
                this.period() === 'all' ? null : (legacy.userGrowthPercent ?? null),
              projectGrowthPercent:
                this.period() === 'all' ? null : (legacy.projectGrowthPercent ?? null),
              verificationSource: 'gateway-summary',
              registrationTrends: [],
              roleDistribution: legacy.roleDistribution.map((r, idx) => ({
                categoryKey:
                  idx === 0
                    ? 'ProjectOwner'
                    : idx === 1
                      ? 'ContractorPM'
                      : 'SiteSupervisor',
                roleLabel: r.roleLabel,
                count: r.count,
                percentage: r.percentage,
                colorHex: idx === 0 ? '#FF7A00' : idx === 1 ? '#00A8FF' : '#8B5CF6',
              })),
            });
          },
          error: (err: unknown) => this.handleLoadError(err),
        });
    }
  }

  private handleLoadError(err: unknown): void {
    this.summary.set(null);
    if (err instanceof ApiProblemError) {
      this.errorMsg.set(err.problem.detail || err.problem.title);
    } else {
      this.errorMsg.set('Unable to load platform dashboard metrics.');
    }
  }

  private buildLinePath(pts: readonly { x: number; y: number }[]): string {
    if (pts.length === 0) {
      return '';
    }
    if (pts.length === 1) {
      return `M ${pts[0].x} ${pts[0].y}`;
    }
    let path = `M ${pts[0].x} ${pts[0].y}`;
    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = pts[i];
      const p1 = pts[i + 1];
      const cx = ((p0.x + p1.x) / 2).toFixed(1);
      path += ` C ${cx} ${p0.y}, ${cx} ${p1.y}, ${p1.x} ${p1.y}`;
    }
    return path;
  }
}
