import { InjectionToken } from '@angular/core';
import { Observable } from 'rxjs';
import {
  AdminCredentialsRequest,
  AdminMfaChallenge,
  AdminMfaVerifyRequest,
  AdminRecoveryCompleteRequest,
  AdminRecoveryStartRequest,
  AdminRecoveryVerifyRequest,
  AdminSessionContext,
} from '../models/admin-auth.model';

export interface AdminAuthGateway {
  signIn(request: AdminCredentialsRequest): Observable<AdminMfaChallenge>;
  verifyMfa(request: AdminMfaVerifyRequest): Observable<AdminSessionContext>;
  resendMfaChallenge(challengeId: string): Observable<AdminMfaChallenge>;
  bootstrapCsrf?(): Observable<{ csrfToken: string }>;
  refreshSession(csrfToken?: string): Observable<AdminSessionContext>;
  startRecovery(request: AdminRecoveryStartRequest): Observable<void>;
  verifyRecovery(request: AdminRecoveryVerifyRequest): Observable<void>;
  completeRecovery(request: AdminRecoveryCompleteRequest): Observable<void>;
  signOut(csrfToken?: string): Observable<void>;
}

export const ADMIN_AUTH_GATEWAY = new InjectionToken<AdminAuthGateway>('ADMIN_AUTH_GATEWAY');
