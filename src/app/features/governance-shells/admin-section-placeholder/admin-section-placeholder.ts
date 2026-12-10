import { Component, OnInit, inject, signal } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { BzIconComponent } from '../../../shared/components/bz-icon/bz-icon';

export interface AdminSectionRouteData {
  readonly screenId: string;
  readonly breadcrumb: string;
  readonly title: string;
  readonly subtitle: string;
  readonly privacyNote: string;
  readonly milestoneRef: string;
}

@Component({
  selector: 'app-admin-section-placeholder',
  standalone: true,
  imports: [BzIconComponent],
  templateUrl: './admin-section-placeholder.html',
  styleUrl: './admin-section-placeholder.scss',
})
export class AdminSectionPlaceholderComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);

  readonly section = signal<AdminSectionRouteData>({
    screenId: 'ADM-SCR',
    breadcrumb: 'Platform Admin',
    title: 'Governance Module',
    subtitle: 'M0 route shell ready for M7 governance integration.',
    privacyNote: 'Metadata-only Admin isolation rules apply.',
    milestoneRef: 'M7',
  });

  ngOnInit(): void {
    const data = this.route.snapshot.data as Partial<AdminSectionRouteData>;
    if (data.screenId && data.title) {
      this.section.set({
        screenId: data.screenId,
        breadcrumb: data.breadcrumb ?? 'Platform Admin',
        title: data.title,
        subtitle: data.subtitle ?? '',
        privacyNote: data.privacyNote ?? '',
        milestoneRef: data.milestoneRef ?? 'M7',
      });
    }
  }
}
