import { Injectable, computed, signal } from '@angular/core';
import { AdminSessionContext, isUtcTimestampExpired } from '../models/admin-auth.model';

/**
 * Holds the active Platform Admin session state in memory.
 * Security rule: Never persist sensitive refresh secrets or forged MFA flags in localStorage.
 * Route guards consume this state for UX routing only; backend authorization is authoritative.
 */
@Injectable({ providedIn: 'root' })
export class AdminSessionService {
  private static readonly STORAGE_KEY = 'buildzync_admin_session';
  private readonly sessionSignal = signal<AdminSessionContext | null>(this.readStoredSession());

  readonly session = this.sessionSignal.asReadonly();
  readonly isAuthenticated = computed(() => this.sessionSignal() !== null);
  readonly isMfaVerified = computed(() => this.sessionSignal()?.mfaVerified === true);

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

  isExpired(nowMs: number = Date.now()): boolean {
    const current = this.sessionSignal();
    if (!current) {
      return false;
    }
    return isUtcTimestampExpired(current.expiresAtUtc, nowMs);
  }

  hasPrivilegedAccess(nowMs: number = Date.now()): boolean {
    return this.isSessionEligible(this.sessionSignal(), nowMs);
  }

  setSession(context: AdminSessionContext, nowMs: number = Date.now()): void {
    if (!this.isSessionEligible(context, nowMs)) {
      this.sessionSignal.set(null);
      this.persistSession(null);
      return;
    }
    this.sessionSignal.set(context);
    this.persistSession(context);
  }

  clearSession(): void {
    this.sessionSignal.set(null);
    this.persistSession(null);
  }

  private readStoredSession(): AdminSessionContext | null {
    try {
      const raw = globalThis.sessionStorage?.getItem(AdminSessionService.STORAGE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw) as AdminSessionContext;
      if (!this.isSessionEligible(parsed, Date.now())) {
        globalThis.sessionStorage?.removeItem(AdminSessionService.STORAGE_KEY);
        return null;
      }
      return parsed;
    } catch {
      return null;
    }
  }

  private persistSession(context: AdminSessionContext | null): void {
    try {
      if (context) {
        globalThis.sessionStorage?.setItem(AdminSessionService.STORAGE_KEY, JSON.stringify(context));
      } else {
        globalThis.sessionStorage?.removeItem(AdminSessionService.STORAGE_KEY);
      }
    } catch {
      // Ignore storage errors in restricted browsing modes.
    }
  }

  private isSessionEligible(context: AdminSessionContext | null, nowMs: number): boolean {
    if (!context) {
      return false;
    }
    if (context.role !== 'PlatformAdmin' || context.mfaVerified !== true) {
      return false;
    }
    if (context.accountState && context.accountState !== 'Active') {
      return false;
    }
    return !isUtcTimestampExpired(context.expiresAtUtc, nowMs);
  }
}
