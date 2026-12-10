import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { ADMIN_API_ENDPOINTS } from '../config/api-endpoints';
import {
  AdminCredentialsRequest,
  AdminMfaChallenge,
  AdminMfaVerifyRequest,
  AdminRecoveryCompleteRequest,
  AdminRecoveryStartRequest,
  AdminRecoveryVerifyRequest,
  AdminSessionContext,
} from '../models/admin-auth.model';
import { AdminAuthGateway } from '../ports/admin-auth.port';

@Injectable()
export class HttpAdminAuthAdapter implements AdminAuthGateway {
  private readonly http = inject(HttpClient);

  signIn(request: AdminCredentialsRequest): Observable<AdminMfaChallenge> {
    return this.http.post<AdminMfaChallenge>(ADMIN_API_ENDPOINTS.auth.signIn, request, {
      withCredentials: true,
    });
  }

  verifyMfa(request: AdminMfaVerifyRequest): Observable<AdminSessionContext> {
    return this.http.post<AdminSessionContext>(ADMIN_API_ENDPOINTS.auth.mfaVerify, request, {
      withCredentials: true,
    });
  }

  resendMfaChallenge(challengeId: string): Observable<AdminMfaChallenge> {
    return this.http.post<AdminMfaChallenge>(
      ADMIN_API_ENDPOINTS.auth.mfaVerify,
      {
        challengeId,
        action: 'resend',
      },
      { withCredentials: true },
    );
  }
  bootstrapCsrf(): Observable<{ csrfToken: string }> {
    return this.http.get<{ csrfToken: string }>(ADMIN_API_ENDPOINTS.auth.csrf, { withCredentials: true });
  }

  refreshSession(csrfToken?: string): Observable<AdminSessionContext> {
    const headers: Record<string, string> = {
      'X-BuildZync-Portal': 'Admin',
    };
    if (csrfToken) {
      headers['X-CSRF-Token'] = csrfToken;
    }
    return this.http.post<AdminSessionContext>(
      ADMIN_API_ENDPOINTS.auth.refreshSession,
      {},
      { withCredentials: true, headers }
    );
  }

  startRecovery(request: AdminRecoveryStartRequest): Observable<void> {
    return this.http.post<void>(ADMIN_API_ENDPOINTS.auth.recoveryStart, request);
  }

  verifyRecovery(request: AdminRecoveryVerifyRequest): Observable<void> {
    return this.http.post<void>(ADMIN_API_ENDPOINTS.auth.recoveryVerify, {
      email: request.email,
      code: request.recoveryCode,
      recoveryCode: request.recoveryCode,
    });
  }

  completeRecovery(request: AdminRecoveryCompleteRequest): Observable<void> {
    return this.http.post<void>(ADMIN_API_ENDPOINTS.auth.recoveryComplete, {
      email: request.email,
      code: request.recoveryCode,
      recoveryCode: request.recoveryCode,
      newPassword: request.newPassword,
    });
  }

  signOut(csrfToken?: string): Observable<void> {
    const headers: Record<string, string> = {
      'X-BuildZync-Portal': 'Admin',
    };
    if (csrfToken) {
      headers['X-CSRF-Token'] = csrfToken;
    }
    return this.http.post<void>(
      ADMIN_API_ENDPOINTS.auth.signOut,
      {},
      { withCredentials: true, headers }
    );
  }
}
