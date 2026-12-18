import { Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { catchError, finalize, of, switchMap } from 'rxjs';
import { ADMIN_AUTH_GATEWAY } from '../../core/ports/admin-auth.port';
import { ADMIN_GOVERNANCE_GATEWAY } from '../../core/ports/admin-governance.port';
import { AdminLiveSyncService } from '../../core/services/admin-live-sync.service';
import { AdminSessionService } from '../../core/services/admin-session.service';
import { LoadingStateService } from '../../core/services/loading-state.service';
import { ToastService } from '../../core/services/toast.service';
import { BzIconComponent } from '../../shared/components/bz-icon/bz-icon';
import { ConfirmModalComponent } from '../../shared/components/confirm-modal/confirm-modal';

@Component({
  selector: 'app-admin-shell',
  standalone: true,
  imports: [RouterOutlet, RouterLink, RouterLinkActive, BzIconComponent, ConfirmModalComponent],
  host: {
    '(document:click)': 'profileMenuOpen.set(false)',
    '(document:keydown.escape)': 'onEscapeKey()',
  },
  templateUrl: './admin-shell.html',
  styleUrl: './admin-shell.scss',
})
export class AdminShellComponent implements OnInit {
  private readonly router = inject(Router);
  private readonly authGateway = inject(ADMIN_AUTH_GATEWAY);
  private readonly governanceGateway = inject(ADMIN_GOVERNANCE_GATEWAY);
  private readonly toastService = inject(ToastService);
  private readonly liveSync = inject(AdminLiveSyncService);
  private readonly destroyRef = inject(DestroyRef);

  readonly sessionService = inject(AdminSessionService);
  readonly loadingService = inject(LoadingStateService);

  readonly mobileOpen = signal(false);
  readonly profileMenuOpen = signal(false);
  readonly signOutModalOpen = signal(false);
  readonly pendingVerifications = signal(0);
  readonly unreadNotifications = signal(0);

  readonly adminDisplayName = computed(() => {
    const raw = this.sessionService.session()?.fullName || 'Platform Admin';
    return raw.replace(/\s*\(Dev Fixture\)/gi, '').trim() || 'Platform Admin';
  });

  ngOnInit(): void {
    this.syncShellBadges();
    this.liveSync.watch(() => this.syncShellBadges(), 8000, this.destroyRef);
  }

  private syncShellBadges(): void {
    this.governanceGateway.getDashboardSummary('30d').subscribe({
      next: (summary) => {
        this.pendingVerifications.set(summary.pendingVerificationCount);
        this.unreadNotifications.set(summary.unreadNotificationsCount);
      },
      error: () => {
        // Keep shell badge counts at safe defaults when summary endpoint is unavailable
      },
    });
  }

  toggleProfileMenu(event: Event): void {
    event.stopPropagation();
    this.profileMenuOpen.update((open) => !open);
  }

  onEscapeKey(): void {
    this.profileMenuOpen.set(false);
    this.mobileOpen.set(false);
  }

  navigateToProfile(): void {
    this.profileMenuOpen.set(false);
    this.mobileOpen.set(false);
    void this.router.navigate(['/admin/settings'], { queryParams: { section: 'profile' } });
  }

  confirmSignOut(): void {
    const csrf$ = this.authGateway.bootstrapCsrf
      ? this.authGateway.bootstrapCsrf().pipe(catchError(() => of({ csrfToken: '' })))
      : of({ csrfToken: '' });

    csrf$
      .pipe(
        switchMap(({ csrfToken }) => this.authGateway.signOut(csrfToken || undefined)),
        finalize(() => {
          this.signOutModalOpen.set(false);
          this.mobileOpen.set(false);
          this.sessionService.clearSession();
          this.toastService.show('Signed out', 'Administrative console session terminated.', 'info');
          void this.router.navigate(['/admin/auth']);
        }),
      )
      .subscribe({
        error: () => {
          // Local session must still clear even if server sign-out request fails
        },
      });
  }
}
