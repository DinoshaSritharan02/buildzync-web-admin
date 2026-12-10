/**
 * Admin Authentication & Mandatory Server-Side MFA Contract (BZ-CONTRACT-AUTH-001).
 * Platform Admin does NOT support Google social login.
 * Never trust a client-asserted MFA boolean as backend authorization.
 */
export type AdminAuthStep = 'credentials' | 'mfa' | 'forgot' | 'reset-password' | 'reset-success';

export interface AdminCredentialsRequest {
  readonly email: string;
  readonly password: string;
}

export interface AdminMfaChallenge {
  readonly challengeId: string;
  readonly expiresAtUtc: string;
  readonly maskedEmail: string;
  readonly resendAvailableAtUtc?: string;
}

export interface AdminMfaVerifyRequest {
  readonly challengeId: string;
  readonly code: string;
  readonly replaceOldestSession?: boolean;
}

export interface AdminRecoveryStartRequest {
  readonly email: string;
}

export interface AdminRecoveryVerifyRequest {
  readonly email: string;
  readonly recoveryCode: string;
}

export interface AdminRecoveryCompleteRequest {
  readonly email: string;
  readonly recoveryCode: string;
  readonly newPassword: string;
}

export interface AdminSessionContext {
  readonly userId: string;
  readonly email: string;
  readonly fullName: string;
  readonly role: 'PlatformAdmin';
  readonly mfaVerified: boolean;
  readonly tokenVersion: number;
  readonly expiresAtUtc: string;
  readonly accountState?: 'Active' | 'Suspended' | 'Deactivated' | 'Pending';
  readonly accessToken?: string;
}

export const DEFAULT_ADMIN_LANDING_ROUTE = '/admin/dashboard';

/**
 * Restricts post-auth redirects strictly to internal /admin/* console routes
 * to prevent open redirects or loops back into /admin/auth.
 */
export function sanitizeAdminReturnUrl(url: string | null | undefined): string {
  if (!url) {
    return DEFAULT_ADMIN_LANDING_ROUTE;
  }
  const trimmed = url.trim();
  if (!trimmed.startsWith('/admin/') || trimmed.startsWith('/admin/auth')) {
    return DEFAULT_ADMIN_LANDING_ROUTE;
  }
  return trimmed;
}

/**
 * Returns true if the UTC timestamp is missing, unparseable, or at/past nowMs.
 */
export function isUtcTimestampExpired(
  isoUtc: string | null | undefined,
  nowMs: number = Date.now(),
): boolean {
  if (!isoUtc || !isoUtc.trim()) {
    return true;
  }
  const parsedMs = Date.parse(isoUtc);
  return Number.isNaN(parsedMs) || parsedMs <= nowMs;
}
