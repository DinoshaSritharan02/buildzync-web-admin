import { Component, OnInit, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { HasUnsavedChanges } from '../../../../core/guards/unsaved-changes.guard';
import { formatAdminDateTime } from '../../../../core/utils/admin-formatters';
import { BzIconComponent } from '../../../../shared/components/bz-icon/bz-icon';
import { ConfirmModalComponent } from '../../../../shared/components/confirm-modal/confirm-modal';
import { StatusBadgeComponent } from '../../../../shared/components/status-badge/status-badge';
import { SettingsStore } from '../../application/settings.store';
import { ALLOWED_TEMPLATE_TOKENS, SettingsSection } from '../../domain/settings.models';

@Component({
  selector: 'app-admin-settings',
  standalone: true,
  imports: [FormsModule, BzIconComponent, StatusBadgeComponent, ConfirmModalComponent],
  providers: [SettingsStore],
  templateUrl: './admin-settings.html',
  styleUrl: './admin-settings.scss',
})
export class AdminSettingsComponent implements OnInit, HasUnsavedChanges {
  readonly store = inject(SettingsStore);
  private readonly route = inject(ActivatedRoute);

  readonly allowedTokens = ALLOWED_TEMPLATE_TOKENS;
  readonly formatDt = formatAdminDateTime;

  ngOnInit(): void {
    const paramSection = this.route.snapshot.queryParamMap.get('section');
    const initial: SettingsSection | undefined =
      paramSection === 'profile' ||
      paramSection === 'templates' ||
      paramSection === 'policies' ||
      paramSection === 'taxonomy'
        ? paramSection
        : undefined;
    this.store.load(initial);

    this.route.queryParamMap.subscribe((params) => {
      const next = params.get('section');
      if (
        next === 'profile' ||
        next === 'templates' ||
        next === 'policies' ||
        next === 'taxonomy' ||
        next === 'hub'
      ) {
        if (next !== this.store.section()) {
          this.store.requestSectionChange(next);
        }
      }
    });
  }

  canDeactivate(): boolean | Promise<boolean> {
    return this.store.canDeactivate();
  }

  sectionLabel(): string {
    switch (this.store.section()) {
      case 'templates':
        return 'Notification Templates';
      case 'policies':
        return 'Policy & Help Records';
      case 'taxonomy':
        return 'Service Categories & Privacy';
      case 'profile':
        return 'My Profile & Sessions';
      default:
        return 'Settings Hub';
    }
  }

  initials(name: string): string {
    return name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() ?? '')
      .join('');
  }
}
