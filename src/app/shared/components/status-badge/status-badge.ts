import { Component, computed, input } from '@angular/core';

@Component({
  selector: 'app-status-badge',
  standalone: true,
  templateUrl: './status-badge.html',
  styleUrl: './status-badge.scss',
})
export class StatusBadgeComponent {
  readonly status = input.required<string>();

  readonly displayLabel = computed(() => {
    const raw = this.status();
    if (raw === 'OnHold') {
      return 'On Hold';
    }
    if (raw === 'PendingReview') {
      return 'Pending Review';
    }
    if (raw === 'NeedsInformation') {
      return 'Needs Information';
    }
    return raw;
  });

  readonly badgeClass = computed(() => {
    switch (this.status()) {
      case 'Active':
      case 'Verified':
      case 'Completed':
      case 'Success':
      case 'Published':
      case 'Delivered':
      case 'Sent':
        return 'ap-badge ap-badge--green';
      case 'Pending':
      case 'Pending Review':
      case 'PendingReview':
      case 'Tendering':
      case 'Queued':
      case 'Dispatched':
      case 'Scheduled':
      case 'Unread':
        return 'ap-badge ap-badge--amber';
      case 'Needs Information':
      case 'NeedsInformation':
      case 'Draft':
      case 'Standard':
        return 'ap-badge ap-badge--blue';
      case 'Suspended':
      case 'Deactivated':
      case 'Rejected':
      case 'Revoked':
      case 'Expired':
      case 'Failed':
        return 'ap-badge ap-badge--red';
      case 'Appealed':
        return 'ap-badge ap-badge--purple';
      case 'OnHold':
      case 'On Hold':
      case 'Inactive':
      case 'Read':
      default:
        return 'ap-badge ap-badge--slate';
    }
  });
}
