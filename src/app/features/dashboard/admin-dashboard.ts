import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { finalize } from 'rxjs';
import { AdminDashboardSummary, DashboardPeriod } from '../../core/models/admin-governance.model';
import { ApiProblemError } from '../../core/models/problem-details.model';
import { ADMIN_GOVERNANCE_GATEWAY } from '../../core/ports/admin-governance.port';
import { BzIconComponent } from '../../shared/components/bz-icon/bz-icon';
import { EmptyStateComponent } from '../../shared/components/empty-state/empty-state';
import { KpiCardComponent } from '../../shared/components/kpi-card/kpi-card';

@Component({
  selector: 'app-admin-dashboard',
  standalone: true,
  imports: [FormsModule, BzIconComponent, KpiCardComponent, EmptyStateComponent],
  templateUrl: './admin-dashboard.html',
  styleUrl: './admin-dashboard.scss',
})
export class AdminDashboardComponent implements OnInit {
  private readonly governanceGateway = inject(ADMIN_GOVERNANCE_GATEWAY);

  readonly period = signal<DashboardPeriod>('30d');
  readonly loading = signal(false);
  readonly errorMsg = signal('');
  readonly summary = signal<AdminDashboardSummary | null>(null);

  ngOnInit(): void {
    this.loadDashboard();
  }

  onPeriodChange(nextPeriod: DashboardPeriod): void {
    this.period.set(nextPeriod);
    this.loadDashboard();
  }

  loadDashboard(): void {
    this.loading.set(true);
    this.errorMsg.set('');

    this.governanceGateway
      .getDashboardSummary(this.period())
      .pipe(finalize(() => this.loading.set(false)))
      .subscribe({
        next: (data) => this.summary.set(data),
        error: (err: unknown) => {
          this.summary.set(null);
          if (err instanceof ApiProblemError) {
            this.errorMsg.set(err.problem.detail || err.problem.title);
          } else {
            this.errorMsg.set('Unable to load platform dashboard metrics.');
          }
        },
      });
  }
}
