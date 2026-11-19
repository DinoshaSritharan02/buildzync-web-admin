import { Component, computed, input } from '@angular/core';

@Component({
  selector: 'app-status-badge',
  standalone: true,
  templateUrl: './status-badge.html',
  styleUrl: './status-badge.scss',
})
export class StatusBadgeComponent {
  readonly status = input.required<string>();

  readonly badgeClass = computed(() => {
    switch (this.status()) {
      case 'Active':
      case 'Verified':
      case 'Completed':
      case 'Success':
        return 'ap-badge ap-badge--green';
      case 'Pending':
      case 'Pending Review':
      case 'Needs Information':
      case 'Tendering':
      case 'OnHold':
        return 'ap-badge ap-badge--amber';
      case 'Suspended':
      case 'Deactivated':
      case 'Rejected':
      case 'Revoked':
      case 'Expired':
      case 'Failed':
        return 'ap-badge ap-badge--red';
      case 'Appealed':
        return 'ap-badge ap-badge--purple';
      case 'Draft':
      case 'Standard':
        return 'ap-badge ap-badge--blue';
      default:
        return 'ap-badge ap-badge--slate';
    }
  });
}
