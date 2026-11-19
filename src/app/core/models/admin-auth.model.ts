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
}

export interface AdminRecoveryStartRequest {
  readonly email: string;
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
  readonly accessToken?: string;
}
