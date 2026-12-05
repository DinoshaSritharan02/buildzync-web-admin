import { InjectionToken } from '@angular/core';
import { Observable } from 'rxjs';
import {
  VerificationCaseDetail,
  VerificationChecklistUpdateRequest,
  VerificationDecisionRequest,
  VerificationEvidencePreviewResult,
} from './verification.models';

export interface VerificationRepository {
  listCases(): Observable<readonly VerificationCaseDetail[]>;
  updateChecklistItem(request: VerificationChecklistUpdateRequest): Observable<VerificationCaseDetail>;
  submitDecision(request: VerificationDecisionRequest): Observable<VerificationCaseDetail>;
  loadEvidencePreview(caseId: string, fileId: string): Observable<VerificationEvidencePreviewResult>;
  setLandingVisibility?(
    organisationId: string,
    featured: boolean,
  ): Observable<{ orgId: string; featuredOnLanding: boolean }>;
}

export const VERIFICATION_REPOSITORY = new InjectionToken<VerificationRepository>(
  'VERIFICATION_REPOSITORY',
);
