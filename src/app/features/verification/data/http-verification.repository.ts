import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { ADMIN_API_ENDPOINTS } from '../../../core/config/api-endpoints';
import {
  VerificationCaseDetail,
  VerificationChecklistUpdateRequest,
  VerificationDecisionRequest,
  VerificationEvidencePreviewResult,
} from '../domain/verification.models';
import { VerificationRepository } from '../domain/verification.repository';

/**
 * Provisional HTTP repository for M7-07 Admin Verification UI.
 * Contract Maturity: DESIGN_PROPOSED / PROVISIONAL pending Dev2 M7-02 freeze:
 * - Route alignment pending between `/v1/admin/verification-queue` (`api_contract_index.md` §3)
 *   and `/v1/admin/verification-submissions` (`Admin_API_Gap_Register.csv` GAP-ADM-04/05/06).
 * - Checklist mutation, short-lived evidence preview grants, appeal adjudication DTOs,
 *   and export audit endpoints remain OPEN / pending Dev2 contract confirmation.
 */
@Injectable()
export class HttpVerificationRepository implements VerificationRepository {
  private readonly http = inject(HttpClient);

  listCases(): Observable<readonly VerificationCaseDetail[]> {
    return this.http.get<readonly VerificationCaseDetail[]>(
      ADMIN_API_ENDPOINTS.governance.verificationSubmissions,
    );
  }

  updateChecklistItem(
    request: VerificationChecklistUpdateRequest,
  ): Observable<VerificationCaseDetail> {
    const headers = new HttpHeaders({
      'If-Match': `"${request.expectedRowVersion}"`,
    });
    return this.http.patch<VerificationCaseDetail>(
      `${ADMIN_API_ENDPOINTS.governance.verificationSubmissionById(request.caseId)}/checklist`,
      {
        code: request.code,
        checked: request.checked,
        notes: request.notes,
        expectedRowVersion: request.expectedRowVersion,
      },
      { headers },
    );
  }

  submitDecision(request: VerificationDecisionRequest): Observable<VerificationCaseDetail> {
    const headers = new HttpHeaders({
      'If-Match': `"${request.expectedRowVersion}"`,
    });
    return this.http.post<VerificationCaseDetail>(
      ADMIN_API_ENDPOINTS.governance.verificationDecision(request.caseId),
      {
        decision: request.decision,
        reason: request.reason,
        expectedRowVersion: request.expectedRowVersion,
        verifiedScope: request.verifiedScope,
        expiresAtUtc: request.expiresAtUtc,
        approvedTier: request.approvedTier,
        cidaGrade: request.cidaGrade,
        cidaRegNo: request.cidaRegNo,
        cidaSpecialty: request.cidaSpecialty,
        cidaExpiresAt: request.cidaExpiresAt,
      },
      { headers },
    );
  }

  loadEvidencePreview(
    caseId: string,
    fileId: string,
  ): Observable<VerificationEvidencePreviewResult> {
    return this.http.get<VerificationEvidencePreviewResult>(
      `${ADMIN_API_ENDPOINTS.governance.verificationSubmissionById(caseId)}/evidence/${encodeURIComponent(fileId)}/preview`,
    );
  }

  setLandingVisibility(
    organisationId: string,
    featured: boolean,
  ): Observable<{ orgId: string; featuredOnLanding: boolean }> {
    return this.http.post<{ orgId: string; featuredOnLanding: boolean }>(
      ADMIN_API_ENDPOINTS.governance.organisationLandingVisibility(organisationId),
      { featured },
    );
  }
}
