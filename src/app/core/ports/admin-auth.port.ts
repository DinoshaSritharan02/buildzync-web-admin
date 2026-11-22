import { InjectionToken } from '@angular/core';
import { Observable } from 'rxjs';
import {
  AdminCredentialsRequest,
  AdminMfaChallenge,
  AdminMfaVerifyRequest,
  AdminRecoveryCompleteRequest,
  AdminRecoveryStartRequest,
  AdminSessionContext,
} from '../models/admin-auth.model';

export interface AdminAuthGateway {
  signIn(request: AdminCredentialsRequest): Observable<AdminMfaChallenge>;
  verifyMfa(request: AdminMfaVerifyRequest): Observable<AdminSessionContext>;
  resendMfaChallenge(challengeId: string): Observable<AdminMfaChallenge>;
  refreshSession(): Observable<AdminSessionContext>;
  startRecovery(request: AdminRecoveryStartRequest): Observable<void>;
  completeRecovery(request: AdminRecoveryCompleteRequest): Observable<void>;
  signOut(): Observable<void>;
}

export const ADMIN_AUTH_GATEWAY = new InjectionToken<AdminAuthGateway>('ADMIN_AUTH_GATEWAY');
