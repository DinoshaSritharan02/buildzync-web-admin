import { Injectable, computed, signal } from '@angular/core';
import { AdminSessionContext } from '../models/admin-auth.model';

/**
 * Holds the active Platform Admin session state in memory.
 * Security rule: Never persist sensitive refresh secrets or forged MFA flags in localStorage.
 * Route guards consume this state for UX routing only; backend authorization is authoritative.
 */
@Injectable({ providedIn: 'root' })
export class AdminSessionService {
  private readonly sessionSignal = signal<AdminSessionContext | null>(null);

  readonly session = this.sessionSignal.asReadonly();
  readonly isAuthenticated = computed(() => this.sessionSignal() !== null);
  readonly isMfaVerified = computed(() => this.sessionSignal()?.mfaVerified === true);
  readonly hasPrivilegedAccess = computed(() => {
    const current = this.sessionSignal();
    return current !== null && current.role === 'PlatformAdmin' && current.mfaVerified === true;
  });

  readonly adminInitials = computed(() => {
    const name = this.sessionSignal()?.fullName?.trim();
    if (!name) {
      return 'PA';
    }
    const parts = name.split(/\s+/).filter(Boolean);
    if (parts.length >= 2) {
      return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
    }
    return name.slice(0, 2).toUpperCase();
  });

  setSession(context: AdminSessionContext): void {
    if (context.role !== 'PlatformAdmin' || !context.mfaVerified) {
      this.sessionSignal.set(null);
      return;
    }
    this.sessionSignal.set(context);
  }

  clearSession(): void {
    this.sessionSignal.set(null);
  }
}
