import { Injectable, isDevMode } from '@angular/core';
import { Observable, of, throwError } from 'rxjs';
import {
  AdminCredentialsRequest,
  AdminMfaChallenge,
  AdminMfaVerifyRequest,
  AdminRecoveryCompleteRequest,
  AdminRecoveryStartRequest,
  AdminRecoveryVerifyRequest,
  AdminSessionContext,
} from '../app/core/models/admin-auth.model';
import { ApiProblemError } from '../app/core/models/problem-details.model';
import { AdminAuthGateway } from '../app/core/ports/admin-auth.port';

/**
 * Development/test-only Admin Auth fixture adapter.
 * Explicitly disabled outside dev mode; never substitutes for Dev1 real MFA verification.
 */
@Injectable()
export class MockAdminAuthAdapter implements AdminAuthGateway {
  private activeChallengeId: string | null = null;
  private activeEmail: string | null = null;

  signIn(request: AdminCredentialsRequest): Observable<AdminMfaChallenge> {
    if (!isDevMode()) {
      return throwError(
        () =>
          new ApiProblemError({
            type: 'https://buildzync.example/problems/forbidden',
            title: 'Mock auth disabled',
            status: 403,
            detail: 'Development auth fixtures cannot execute in production builds.',
            errorCode: 'MOCK_AUTH_DISABLED',
          }),
      );
    }

    const email = request.email.trim().toLowerCase();
    if (!email.includes('@') || !request.password.trim()) {
      return throwError(
        () =>
          new ApiProblemError({
            type: 'https://buildzync.example/problems/validation',
            title: 'Invalid credentials',
            status: 422,
            detail: 'Enter a valid administrator email and password.',
            errorCode: 'INVALID_CREDENTIALS',
          }),
      );
    }

    if (email === 'locked@buildzync.lk') {
      return throwError(
        () =>
          new ApiProblemError({
            type: 'https://buildzync.example/problems/account-locked',
            title: 'Administrator account locked',
            status: 423,
            detail: 'This administrator account is locked due to security policy.',
            errorCode: 'ACCOUNT_LOCKED',
          }),
      );
    }

    if (email === 'throttled@buildzync.lk') {
      return throwError(
        () =>
          new ApiProblemError({
            type: 'https://buildzync.example/problems/rate-limited',
            title: 'Too many sign-in attempts',
            status: 429,
            detail: 'Too many authentication attempts. Wait 30 seconds before retrying.',
            errorCode: 'AUTH_THROTTLED',
          }),
      );
    }

    if (!email.endsWith('@buildzync.lk') && !email.includes('admin')) {
      return throwError(
        () =>
          new ApiProblemError({
            type: 'https://buildzync.example/problems/forbidden',
            title: 'Access denied',
            status: 403,
            detail: 'Platform Admin access required.',
            errorCode: 'ADMIN_ROLE_REQUIRED',
          }),
      );
    }

    this.activeChallengeId = `mfa-dev-${Date.now()}`;
    this.activeEmail = email;
    const now = Date.now();

    return of({
      challengeId: this.activeChallengeId,
      expiresAtUtc: new Date(now + 5 * 60_000).toISOString(),
      maskedEmail: email.replace(/(^.).*(@.*$)/, '$1***$2'),
      resendAvailableAtUtc: new Date(now + 30_000).toISOString(),
    });
  }

  verifyMfa(request: AdminMfaVerifyRequest): Observable<AdminSessionContext> {
    if (!isDevMode()) {
      return throwError(
        () =>
          new ApiProblemError({
            type: 'https://buildzync.example/problems/forbidden',
            title: 'Mock MFA disabled',
            status: 403,
            detail: 'Development MFA fixtures cannot execute in production builds.',
            errorCode: 'MOCK_MFA_DISABLED',
          }),
      );
    }

    if (!this.activeChallengeId || request.challengeId !== this.activeChallengeId) {
      return throwError(
        () =>
          new ApiProblemError({
            type: 'https://buildzync.example/problems/auth-challenge',
            title: 'MFA challenge expired',
            status: 401,
            detail: 'Authentication challenge expired or invalid. Sign in again.',
            errorCode: 'MFA_CHALLENGE_INVALID',
          }),
      );
    }

    if (!/^\d{6}$/.test(request.code.trim())) {
      return throwError(
        () =>
          new ApiProblemError({
            type: 'https://buildzync.example/problems/validation',
            title: 'Invalid verification code',
            status: 422,
            detail: 'Enter the 6-digit authenticator code.',
            errorCode: 'MFA_CODE_FORMAT_INVALID',
          }),
      );
    }

    return of({
      userId: 'usr-adm-dev-01',
      email: this.activeEmail ?? 'admin@buildzync.lk',
      fullName: 'Platform Governance Admin',
      role: 'PlatformAdmin',
      mfaVerified: true,
      tokenVersion: 1,
      expiresAtUtc: new Date(Date.now() + 15 * 60_000).toISOString(),
    });
  }

  resendMfaChallenge(challengeId: string): Observable<AdminMfaChallenge> {
    if (!isDevMode()) {
      return throwError(
        () =>
          new ApiProblemError({
            type: 'https://buildzync.example/problems/forbidden',
            title: 'Mock MFA disabled',
            status: 403,
            detail: 'Development MFA fixtures cannot execute in production builds.',
          }),
      );
    }
    this.activeChallengeId = `${challengeId}-r`;
    const now = Date.now();
    return of({
      challengeId: this.activeChallengeId,
      expiresAtUtc: new Date(now + 5 * 60_000).toISOString(),
      maskedEmail: 'a***@buildzync.lk',
      resendAvailableAtUtc: new Date(now + 30_000).toISOString(),
    });
  }

  refreshSession(): Observable<AdminSessionContext> {
    if (!isDevMode()) {
      return throwError(
        () =>
          new ApiProblemError({
            type: 'https://buildzync.example/problems/forbidden',
            title: 'Mock auth disabled',
            status: 403,
            detail: 'Development auth fixtures cannot execute in production builds.',
            errorCode: 'MOCK_AUTH_DISABLED',
          }),
      );
    }

    if (!this.activeEmail) {
      return throwError(
        () =>
          new ApiProblemError({
            type: 'https://buildzync.example/problems/unauthorized',
            title: 'Session expired',
            status: 401,
            detail: 'Administrative session expired. Re-authenticate with MFA.',
            errorCode: 'SESSION_EXPIRED',
          }),
      );
    }

    return of({
      userId: 'usr-adm-dev-01',
      email: this.activeEmail,
      fullName: 'Platform Governance Admin',
      role: 'PlatformAdmin',
      mfaVerified: true,
      tokenVersion: 1,
      accountState: 'Active',
      expiresAtUtc: new Date(Date.now() + 15 * 60_000).toISOString(),
    });
  }

  startRecovery(_request: AdminRecoveryStartRequest): Observable<void> {
    return of(void 0);
  }

  verifyRecovery(_request: AdminRecoveryVerifyRequest): Observable<void> {
    return of(void 0);
  }

  completeRecovery(_request: AdminRecoveryCompleteRequest): Observable<void> {
    return of(void 0);
  }

  signOut(): Observable<void> {
    this.activeChallengeId = null;
    this.activeEmail = null;
    return of(void 0);
  }
}
