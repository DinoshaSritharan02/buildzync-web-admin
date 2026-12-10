import { Injectable, inject, isDevMode } from '@angular/core';
import { Observable, of, throwError } from 'rxjs';
import { ADMIN_ALLOW_MOCK_ADAPTERS } from './mock-admin-governance.adapter';
import { ApiProblemError } from '../app/core/models/problem-details.model';
import {
  DEFAULT_VERIFICATION_SCOPE,
  VerificationCaseDetail,
  VerificationChecklistUpdateRequest,
  VerificationDecisionRequest,
  VerificationEvidencePreviewResult,
  isDecisionAllowedForState,
  VerificationDecisionMode,
} from '../app/features/verification/domain/verification.models';
import { VerificationRepository } from '../app/features/verification/domain/verification.repository';

function createInitialMockCases(): VerificationCaseDetail[] {
  return [
    {
      id: 'VER-2026-101',
      orgId: 'ORG-APEX-01',
      companyName: 'Apex Build Contractors (Pvt) Ltd',
      legalName: 'Apex Build Contractors Private Limited',
      applicantName: 'Nimal Perera',
      district: 'Colombo',
      yearsInBusiness: 11,
      businessRegNo: 'PV-00184920',
      cidaGrade: 'C1',
      accountState: 'Active',
      verificationState: 'Pending Review',
      currentEvidenceVersion: 2,
      rowVersion: 3,
      submittedAtUtc: '2026-11-18T08:30:00Z',
      evidenceHistory: [
        {
          version: 2,
          uploadedAtUtc: '2026-11-18T08:30:00Z',
          submittedByName: 'Nimal Perera',
          files: [
            {
              fileId: 'evf-101-brn-v2',
              docType: 'BRN Certificate',
              fileName: 'Apex-ROC-Form20-v2.pdf',
              fileFormat: 'PDF',
              sizeLabel: '1.8 MB',
              uploadedAtUtc: '2026-11-18T08:30:00Z',
              status: 'Available',
              previewSummary: 'Registrar of Companies Sri Lanka Form 20 & Certificate of Incorporation PV-00184920.',
            },
            {
              fileId: 'evf-101-cida-v2',
              docType: 'CIDA Registration Book',
              fileName: 'Apex-CIDA-C1-2026.pdf',
              fileFormat: 'PDF',
              sizeLabel: '2.4 MB',
              uploadedAtUtc: '2026-11-18T08:30:00Z',
              status: 'Available',
              previewSummary: 'CIDA National Registration C1 Building Construction grade renewal certificate.',
            },
            {
              fileId: 'evf-101-tax-v2',
              docType: 'Tax Clearance (TIN)',
              fileName: 'Apex-IRD-TIN-2026.png',
              fileFormat: 'PNG',
              sizeLabel: '640 KB',
              uploadedAtUtc: '2026-11-18T08:30:00Z',
              status: 'Available',
              previewSummary: 'Inland Revenue Department Taxpayer Identification registration extract.',
            },
            {
              fileId: 'evf-101-comp-v2',
              docType: 'Past Completion Certificates',
              fileName: 'Apex-Completion-Portfolio.dwg',
              fileFormat: 'DWG',
              sizeLabel: '4.1 MB',
              uploadedAtUtc: '2026-11-18T08:30:00Z',
              status: 'Unsupported',
              failureHint: 'Unsupported CAD file format (.dwg). Ask contractor for PDF/PNG export.',
            },
          ],
        },
        {
          version: 1,
          uploadedAtUtc: '2026-11-10T10:15:00Z',
          submittedByName: 'Nimal Perera',
          files: [
            {
              fileId: 'evf-101-brn-v1',
              docType: 'BRN Certificate',
              fileName: 'Apex-ROC-Initial-v1.pdf',
              fileFormat: 'PDF',
              sizeLabel: '1.2 MB',
              uploadedAtUtc: '2026-11-10T10:15:00Z',
              status: 'Available',
              previewSummary: 'Initial Form 1 incorporation upload prior to Form 20 director addendum.',
            },
          ],
        },
      ],
      checklist: [
        {
          code: 'CHK-BRN',
          label: 'BRN Certificate Check (CHK-BRN)',
          description: 'Verify company name and PV/BRN match Registrar of Companies Sri Lanka extract.',
          checked: true,
          notes: 'PV-00184920 matches Form 20 legal name.',
        },
        {
          code: 'CHK-CIDA',
          label: 'CIDA Registration & Grade Check (CHK-CIDA)',
          description: 'Confirm CIDA contractor grading and active cycle validity on CIDA register.',
          checked: true,
          notes: 'C1 certificate legible; expiry pending final review.',
        },
        {
          code: 'CHK-TAX',
          label: 'Tax Clearance / TIN Verification (CHK-TAX)',
          description: 'Validate Inland Revenue TIN document and entity alignment.',
          checked: false,
          notes: '',
        },
        {
          code: 'CHK-ID',
          label: 'Authorized Signatory Identity (CHK-ID)',
          description: 'Verify primary contractor PM signatory matches board authorization.',
          checked: false,
          notes: '',
        },
      ],
      decisionHistory: [
        {
          id: 'DEC-101-1',
          evidenceVersion: 1,
          decision: 'Needs Information',
          verifiedScope: 'Clarification requested on Form 20 director signatory',
          expiresAtUtc: null,
          reason: 'Initial upload omitted current Form 20 director authorization page.',
          adminName: 'Sanjaya Bandara (Fixture)',
          timestampUtc: '2026-11-12T11:20:00Z',
          isSyntheticDevRecord: true,
        },
      ],
    },
    {
      id: 'VER-2026-102',
      orgId: 'ORG-SUMMIT-02',
      companyName: 'Summit Build Studio (Pvt) Ltd',
      legalName: 'Summit Build Studio Private Limited',
      applicantName: 'Kamal Jayasuriya',
      district: 'Gampaha',
      yearsInBusiness: 5,
      businessRegNo: 'PV-00293011',
      cidaGrade: 'C3',
      accountState: 'Pending',
      verificationState: 'Pending Review',
      currentEvidenceVersion: 1,
      rowVersion: 1,
      submittedAtUtc: '2026-11-19T14:10:00Z',
      evidenceHistory: [
        {
          version: 1,
          uploadedAtUtc: '2026-11-19T14:10:00Z',
          submittedByName: 'Kamal Jayasuriya',
          files: [
            {
              fileId: 'evf-102-brn-v1',
              docType: 'BRN Certificate',
              fileName: 'Summit-BR-Cert.pdf',
              fileFormat: 'PDF',
              sizeLabel: '2.1 MB',
              uploadedAtUtc: '2026-11-19T14:10:00Z',
              status: 'Available',
              previewSummary: 'Business Registration PV-00293011 uploaded by Summit Build Studio.',
            },
            {
              fileId: 'evf-102-cida-v1',
              docType: 'CIDA Registration Book',
              fileName: 'Summit-CIDA-C3.pdf',
              fileFormat: 'PDF',
              sizeLabel: '0 KB',
              uploadedAtUtc: '2026-11-19T14:10:00Z',
              status: 'Missing',
              failureHint: 'Uploaded object key missing from storage. Request fresh CIDA book upload.',
            },
          ],
        },
      ],
      checklist: [
        {
          code: 'CHK-BRN',
          label: 'BRN Certificate Check (CHK-BRN)',
          description: 'Verify company name and PV/BRN match Registrar of Companies Sri Lanka extract.',
          checked: false,
          notes: '',
        },
        {
          code: 'CHK-CIDA',
          label: 'CIDA Registration & Grade Check (CHK-CIDA)',
          description: 'Confirm CIDA contractor grading and active cycle validity on CIDA register.',
          checked: false,
          notes: '',
        },
        {
          code: 'CHK-TAX',
          label: 'Tax Clearance / TIN Verification (CHK-TAX)',
          description: 'Validate Inland Revenue TIN document and entity alignment.',
          checked: false,
          notes: '',
        },
        {
          code: 'CHK-ID',
          label: 'Authorized Signatory Identity (CHK-ID)',
          description: 'Verify primary contractor PM signatory matches board authorization.',
          checked: false,
          notes: '',
        },
      ],
      decisionHistory: [],
    },
    {
      id: 'VER-2026-103',
      orgId: 'ORG-KANDY-03',
      companyName: 'Kandy Ridge Civil Engineering',
      legalName: 'Kandy Ridge Civil Engineering (Pvt) Ltd',
      applicantName: 'Ruwan Wijeratne',
      district: 'Kandy',
      yearsInBusiness: 9,
      businessRegNo: 'PV-00210455',
      cidaGrade: 'C2',
      accountState: 'Active',
      verificationState: 'Needs Information',
      currentEvidenceVersion: 1,
      rowVersion: 2,
      submittedAtUtc: '2026-11-14T09:45:00Z',
      evidenceHistory: [
        {
          version: 1,
          uploadedAtUtc: '2026-11-14T09:45:00Z',
          submittedByName: 'Ruwan Wijeratne',
          files: [
            {
              fileId: 'evf-103-tax-v1',
              docType: 'Tax Clearance (TIN)',
              fileName: 'KandyRidge-TIN-ExpiredLink.pdf',
              fileFormat: 'PDF',
              sizeLabel: '920 KB',
              uploadedAtUtc: '2026-11-14T09:45:00Z',
              status: 'ExpiredAccess',
              failureHint: 'Pre-signed evidence preview grant expired. Request refreshed grant.',
            },
          ],
        },
      ],
      checklist: [
        { code: 'CHK-BRN', label: 'BRN Certificate Check (CHK-BRN)', description: 'ROC BRN match.', checked: true, notes: '' },
        { code: 'CHK-CIDA', label: 'CIDA Registration & Grade Check (CHK-CIDA)', description: 'CIDA C2 active.', checked: true, notes: '' },
        { code: 'CHK-TAX', label: 'Tax Clearance / TIN Verification (CHK-TAX)', description: 'TIN clarity check.', checked: false, notes: 'Awaiting clearer scan.' },
        { code: 'CHK-ID', label: 'Authorized Signatory Identity (CHK-ID)', description: 'Signatory ID.', checked: true, notes: '' },
      ],
      decisionHistory: [
        {
          id: 'DEC-103-1',
          evidenceVersion: 1,
          decision: 'Needs Information',
          verifiedScope: 'Needs Information: Clearer TIN scan required',
          expiresAtUtc: null,
          reason: 'TIN registration number was cropped in uploaded scan.',
          adminName: 'Sanjaya Bandara (Fixture)',
          timestampUtc: '2026-11-15T07:30:00Z',
          isSyntheticDevRecord: true,
        },
      ],
    },
    {
      id: 'VER-2026-104',
      orgId: 'ORG-GALLE-04',
      companyName: 'Southern Coast Builders (Pvt) Ltd',
      legalName: 'Southern Coast Builders Private Limited',
      applicantName: 'Harsha Fernando',
      district: 'Galle',
      yearsInBusiness: 14,
      businessRegNo: 'PV-00142890',
      cidaGrade: 'C1',
      accountState: 'Active',
      verificationState: 'Verified',
      currentEvidenceVersion: 2,
      rowVersion: 4,
      submittedAtUtc: '2026-10-29T11:00:00Z',
      verifiedScope: DEFAULT_VERIFICATION_SCOPE,
      certificateExpiresAtUtc: '2027-11-30',
      evidenceHistory: [
        {
          version: 2,
          uploadedAtUtc: '2026-10-29T11:00:00Z',
          submittedByName: 'Harsha Fernando',
          files: [
            {
              fileId: 'evf-104-brn-v2',
              docType: 'BRN Certificate',
              fileName: 'SouthernCoast-BRN.pdf',
              fileFormat: 'PDF',
              sizeLabel: '1.5 MB',
              uploadedAtUtc: '2026-10-29T11:00:00Z',
              status: 'Available',
              previewSummary: 'Verified PV-00142890 incorporation document.',
            },
          ],
        },
      ],
      checklist: [
        { code: 'CHK-BRN', label: 'BRN Certificate Check (CHK-BRN)', description: 'ROC BRN match.', checked: true, notes: 'Verified' },
        { code: 'CHK-CIDA', label: 'CIDA Registration & Grade Check (CHK-CIDA)', description: 'CIDA C1 active.', checked: true, notes: 'Verified' },
        { code: 'CHK-TAX', label: 'Tax Clearance / TIN Verification (CHK-TAX)', description: 'TIN active.', checked: true, notes: 'Verified' },
        { code: 'CHK-ID', label: 'Authorized Signatory Identity (CHK-ID)', description: 'Signatory ID.', checked: true, notes: 'Verified' },
      ],
      decisionHistory: [
        {
          id: 'DEC-104-1',
          evidenceVersion: 2,
          decision: 'Verified',
          verifiedScope: DEFAULT_VERIFICATION_SCOPE,
          expiresAtUtc: '2027-11-30',
          reason: 'All BRN, CIDA C1, TIN, and signatory checks completed.',
          adminName: 'Sanjaya Bandara (Fixture)',
          timestampUtc: '2026-11-02T14:20:00Z',
          isSyntheticDevRecord: true,
        },
      ],
    },
    {
      id: 'VER-2026-105',
      orgId: 'ORG-KUR-05',
      companyName: 'Wayamba Timber & Civil',
      legalName: 'Wayamba Timber and Civil Works',
      applicantName: 'Pradeep Kumara',
      district: 'Kurunegala',
      yearsInBusiness: 3,
      businessRegNo: 'W-0098123',
      cidaGrade: 'C3',
      accountState: 'Active',
      verificationState: 'Rejected',
      currentEvidenceVersion: 1,
      rowVersion: 2,
      submittedAtUtc: '2026-10-18T08:00:00Z',
      evidenceHistory: [
        {
          version: 1,
          uploadedAtUtc: '2026-10-18T08:00:00Z',
          submittedByName: 'Pradeep Kumara',
          files: [
            {
              fileId: 'evf-105-denied',
              docType: 'BRN Certificate',
              fileName: 'Wayamba-Restricted-Doc.pdf',
              fileFormat: 'PDF',
              sizeLabel: '800 KB',
              uploadedAtUtc: '2026-10-18T08:00:00Z',
              status: 'DeniedAccess',
              failureHint: 'Evidence access denied by object retention policy.',
            },
          ],
        },
      ],
      checklist: [
        { code: 'CHK-BRN', label: 'BRN Certificate Check (CHK-BRN)', description: 'ROC BRN match.', checked: false, notes: 'Mismatch with trading name.' },
        { code: 'CHK-CIDA', label: 'CIDA Registration & Grade Check (CHK-CIDA)', description: 'CIDA grade.', checked: false, notes: '' },
        { code: 'CHK-TAX', label: 'Tax Clearance / TIN Verification (CHK-TAX)', description: 'TIN check.', checked: false, notes: '' },
        { code: 'CHK-ID', label: 'Authorized Signatory Identity (CHK-ID)', description: 'Signatory ID.', checked: false, notes: '' },
      ],
      decisionHistory: [
        {
          id: 'DEC-105-1',
          evidenceVersion: 1,
          decision: 'Rejected',
          verifiedScope: 'Rejected: Entity mismatch',
          expiresAtUtc: null,
          reason: 'Submitted certificate belongs to an unrelated sole proprietorship.',
          adminName: 'Sanjaya Bandara (Fixture)',
          timestampUtc: '2026-10-20T16:10:00Z',
          isSyntheticDevRecord: true,
        },
      ],
    },
    {
      id: 'VER-2026-106',
      orgId: 'ORG-MAT-06',
      companyName: 'Ruhuna Structural Works (Pvt) Ltd',
      legalName: 'Ruhuna Structural Works Private Limited',
      applicantName: 'Asanka Silva',
      district: 'Matara',
      yearsInBusiness: 7,
      businessRegNo: 'PV-00221144',
      cidaGrade: 'C2',
      accountState: 'Active',
      verificationState: 'Expired',
      currentEvidenceVersion: 1,
      rowVersion: 2,
      submittedAtUtc: '2025-11-01T09:00:00Z',
      certificateExpiresAtUtc: '2026-11-01',
      evidenceHistory: [
        {
          version: 1,
          uploadedAtUtc: '2025-11-01T09:00:00Z',
          submittedByName: 'Asanka Silva',
          files: [
            {
              fileId: 'evf-106-cida-v1',
              docType: 'CIDA Registration Book',
              fileName: 'Ruhuna-CIDA-2025.pdf',
              fileFormat: 'PDF',
              sizeLabel: '1.9 MB',
              uploadedAtUtc: '2025-11-01T09:00:00Z',
              status: 'Available',
              previewSummary: 'Prior cycle CIDA book expired on 01 Nov 2026.',
            },
          ],
        },
      ],
      checklist: [
        { code: 'CHK-BRN', label: 'BRN Certificate Check (CHK-BRN)', description: 'ROC BRN match.', checked: true, notes: '' },
        { code: 'CHK-CIDA', label: 'CIDA Registration & Grade Check (CHK-CIDA)', description: 'CIDA grade.', checked: false, notes: 'Prior cycle expired.' },
        { code: 'CHK-TAX', label: 'Tax Clearance / TIN Verification (CHK-TAX)', description: 'TIN check.', checked: true, notes: '' },
        { code: 'CHK-ID', label: 'Authorized Signatory Identity (CHK-ID)', description: 'Signatory ID.', checked: true, notes: '' },
      ],
      decisionHistory: [
        {
          id: 'DEC-106-1',
          evidenceVersion: 1,
          decision: 'Expired',
          verifiedScope: 'Prior verification cycle lapsed',
          expiresAtUtc: '2026-11-01',
          reason: 'CIDA annual renewal validity window lapsed on 01 Nov 2026.',
          adminName: 'System Expiry Monitor (Fixture)',
          timestampUtc: '2026-11-02T00:00:00Z',
          isSyntheticDevRecord: true,
        },
      ],
    },
    {
      id: 'VER-2026-107',
      orgId: 'ORG-NEG-07',
      companyName: 'LankaMetro MEP Solutions',
      legalName: 'LankaMetro MEP Solutions (Pvt) Ltd',
      applicantName: 'Dilantha Peris',
      district: 'Colombo',
      yearsInBusiness: 8,
      businessRegNo: 'PV-00199304',
      cidaGrade: 'SP',
      accountState: 'Suspended',
      verificationState: 'Revoked',
      currentEvidenceVersion: 1,
      rowVersion: 3,
      submittedAtUtc: '2026-08-12T10:00:00Z',
      evidenceHistory: [
        {
          version: 1,
          uploadedAtUtc: '2026-08-12T10:00:00Z',
          submittedByName: 'Dilantha Peris',
          files: [
            {
              fileId: 'evf-107-brn',
              docType: 'BRN Certificate',
              fileName: 'LankaMetro-BRN.pdf',
              fileFormat: 'PDF',
              sizeLabel: '1.1 MB',
              uploadedAtUtc: '2026-08-12T10:00:00Z',
              status: 'Available',
              previewSummary: 'Historical BRN retained in immutable evidence archive.',
            },
          ],
        },
      ],
      checklist: [
        { code: 'CHK-BRN', label: 'BRN Certificate Check (CHK-BRN)', description: 'ROC BRN match.', checked: true, notes: '' },
        { code: 'CHK-CIDA', label: 'CIDA Registration & Grade Check (CHK-CIDA)', description: 'CIDA SP specialty.', checked: false, notes: 'Specialty suspension cited.' },
        { code: 'CHK-TAX', label: 'Tax Clearance / TIN Verification (CHK-TAX)', description: 'TIN check.', checked: true, notes: '' },
        { code: 'CHK-ID', label: 'Authorized Signatory Identity (CHK-ID)', description: 'Signatory ID.', checked: true, notes: '' },
      ],
      decisionHistory: [
        {
          id: 'DEC-107-1',
          evidenceVersion: 1,
          decision: 'Revoked',
          verifiedScope: 'Revoked: CIDA specialty clearance withdrawn',
          expiresAtUtc: null,
          reason: 'CIDA specialty registration lapsed during compliance audit.',
          adminName: 'Sanjaya Bandara (Fixture)',
          timestampUtc: '2026-10-05T13:15:00Z',
          isSyntheticDevRecord: true,
        },
      ],
    },
    {
      id: 'VER-2026-108',
      orgId: 'ORG-JAF-08',
      companyName: 'Northern Horizon Builders',
      legalName: 'Northern Horizon Builders (Pvt) Ltd',
      applicantName: 'Kajanthan Nadarajah',
      district: 'Jaffna',
      yearsInBusiness: 6,
      businessRegNo: 'PV-00264109',
      cidaGrade: 'C2',
      accountState: 'Suspended',
      verificationState: 'Appealed',
      currentEvidenceVersion: 2,
      rowVersion: 3,
      submittedAtUtc: '2026-11-16T07:20:00Z',
      evidenceHistory: [
        {
          version: 2,
          uploadedAtUtc: '2026-11-16T07:20:00Z',
          submittedByName: 'Kajanthan Nadarajah',
          files: [
            {
              fileId: 'evf-108-appeal-cida',
              docType: 'CIDA Registration Book',
              fileName: 'NorthernHorizon-CIDA-Updated-v2.pdf',
              fileFormat: 'PDF',
              sizeLabel: '2.0 MB',
              uploadedAtUtc: '2026-11-16T07:20:00Z',
              status: 'Available',
              previewSummary: 'Updated CIDA C2 renewal certificate uploaded with appeal.',
            },
          ],
        },
        {
          version: 1,
          uploadedAtUtc: '2026-11-05T12:00:00Z',
          submittedByName: 'Kajanthan Nadarajah',
          files: [
            {
              fileId: 'evf-108-v1',
              docType: 'BRN Certificate',
              fileName: 'NorthernHorizon-BRN-v1.pdf',
              fileFormat: 'PDF',
              sizeLabel: '1.4 MB',
              uploadedAtUtc: '2026-11-05T12:00:00Z',
              status: 'Available',
              previewSummary: 'Original BRN incorporation certificate PV-00264109.',
            },
          ],
        },
      ],
      checklist: [
        { code: 'CHK-BRN', label: 'BRN Certificate Check (CHK-BRN)', description: 'ROC BRN match.', checked: true, notes: '' },
        { code: 'CHK-CIDA', label: 'CIDA Registration & Grade Check (CHK-CIDA)', description: 'CIDA C2.', checked: true, notes: '' },
        { code: 'CHK-TAX', label: 'Tax Clearance / TIN Verification (CHK-TAX)', description: 'TIN check.', checked: true, notes: '' },
        { code: 'CHK-ID', label: 'Authorized Signatory Identity (CHK-ID)', description: 'Signatory ID.', checked: true, notes: '' },
      ],
      appeal: {
        appealId: 'APL-2026-08',
        statement:
          'We submitted updated CIDA C2 certificate v2 stamped on 15 Nov 2026. Requesting formal verification appeal review.',
        submittedAtUtc: '2026-11-16T07:20:00Z',
        previousDecision: 'Rejected',
        status: 'AppealPending',
        evidenceVersion: 2,
      },
      decisionHistory: [
        {
          id: 'DEC-108-1',
          evidenceVersion: 1,
          decision: 'Rejected',
          verifiedScope: 'Rejected: Prior CIDA stamp illegible',
          expiresAtUtc: null,
          reason: 'CIDA seal unreadable in version 1 submission.',
          adminName: 'Sanjaya Bandara (Fixture)',
          timestampUtc: '2026-11-09T15:00:00Z',
          isSyntheticDevRecord: true,
        },
      ],
    },
  ];
}

export function canExecuteMockVerification(
  devMode: boolean,
  allowMocksToken: boolean,
): boolean {
  return devMode && allowMocksToken;
}

/**
 * Development/test-only Business Verification repository (M7-07).
 * Fails closed whenever Angular is outside dev mode or mock adapters are disallowed.
 * Simulated mutations keep accountState independent from verificationState (ADM-STATE-01).
 */
@Injectable()
export class MockVerificationRepository implements VerificationRepository {
  private readonly allowMocks = inject(ADMIN_ALLOW_MOCK_ADAPTERS);
  private cases: VerificationCaseDetail[] = createInitialMockCases();

  private isMockExecutionAllowed(): boolean {
    return canExecuteMockVerification(isDevMode(), this.allowMocks);
  }

  listCases(): Observable<readonly VerificationCaseDetail[]> {
    if (!this.isMockExecutionAllowed()) {
      return this.mockDisabledError();
    }
    return of(this.cases.map((c) => structuredClone(c)));
  }

  updateChecklistItem(
    request: VerificationChecklistUpdateRequest,
  ): Observable<VerificationCaseDetail> {
    if (!this.isMockExecutionAllowed()) {
      return this.mockDisabledError();
    }

    const existing = this.cases.find((c) => c.id === request.caseId);
    if (!existing) {
      return this.problemError(404, 'CASE_NOT_FOUND', 'Verification case not found.');
    }
    if (existing.rowVersion !== request.expectedRowVersion) {
      return this.problemError(
        409,
        'CONCURRENCY_CONFLICT',
        'Verification case was updated elsewhere. Refresh before editing the checklist.',
      );
    }

    const updated: VerificationCaseDetail = {
      ...existing,
      rowVersion: existing.rowVersion + 1,
      checklist: existing.checklist.map((item) =>
        item.code === request.code
          ? { ...item, checked: request.checked, notes: request.notes }
          : item,
      ),
    };

    this.cases = this.cases.map((c) => (c.id === updated.id ? updated : c));
    return of(structuredClone(updated));
  }

  submitDecision(request: VerificationDecisionRequest): Observable<VerificationCaseDetail> {
    if (!this.isMockExecutionAllowed()) {
      return this.mockDisabledError();
    }

    const existing = this.cases.find((c) => c.id === request.caseId);
    if (!existing) {
      return this.problemError(404, 'CASE_NOT_FOUND', 'Verification case not found.');
    }
    if (existing.rowVersion !== request.expectedRowVersion) {
      return this.problemError(
        409,
        'CONCURRENCY_CONFLICT',
        'Verification case version is stale. Refresh the case before recording a decision.',
      );
    }
    if (existing.verificationState === request.decision) {
      return this.problemError(
        409,
        'ALREADY_DECIDED',
        `Verification case is already in state "${request.decision}".`,
      );
    }

    const mode: VerificationDecisionMode =
      request.decision === 'Verified' ? 'Approve' : request.decision;
    if (!isDecisionAllowedForState(existing.verificationState, mode)) {
      return this.problemError(
        422,
        'INVALID_VERIFICATION_TRANSITION',
        `Transition from "${existing.verificationState}" to "${request.decision}" is not permitted.`,
      );
    }

    const trimmedReason = request.reason.trim();
    if (trimmedReason.length < 5) {
      return this.problemError(
        422,
        'DECISION_REASON_REQUIRED',
        'Provide a justification note of at least 5 characters.',
      );
    }

    if (request.decision === 'Verified') {
      const remaining = existing.checklist.filter((item) => !item.checked).length;
      if (remaining > 0) {
        return this.problemError(
          422,
          'CHECKLIST_INCOMPLETE',
          `Complete all ${remaining} remaining compliance checklist item(s) before approving.`,
        );
      }
      if (!request.expiresAtUtc) {
        return this.problemError(
          422,
          'EXPIRY_DATE_REQUIRED',
          'Verification certificate expiry date is required.',
        );
      }
    }

    const scopeLabel =
      request.decision === 'Verified'
        ? request.verifiedScope?.trim() || DEFAULT_VERIFICATION_SCOPE
        : `${request.decision}: ${trimmedReason}`;

    const newDecision = {
      id: `DEC-${Date.now()}`,
      evidenceVersion: existing.currentEvidenceVersion,
      decision: request.decision,
      verifiedScope: scopeLabel,
      expiresAtUtc: request.decision === 'Verified' ? (request.expiresAtUtc ?? null) : null,
      reason: trimmedReason,
      adminName: 'Platform Admin (Dev Fixture)',
      timestampUtc: new Date().toISOString(),
      isSyntheticDevRecord: true,
    };

    const updated: VerificationCaseDetail = {
      ...existing,
      verificationState: request.decision,
      rowVersion: existing.rowVersion + 1,
      verifiedScope: request.decision === 'Verified' ? scopeLabel : existing.verifiedScope,
      certificateExpiresAtUtc:
        request.decision === 'Verified'
          ? (request.expiresAtUtc ?? null)
          : existing.certificateExpiresAtUtc,
      appeal: existing.appeal
        ? { ...existing.appeal, status: 'AppealReviewed' }
        : undefined,
      // Keep accountState strictly untouched (ADM-STATE-01)
      decisionHistory: [newDecision, ...existing.decisionHistory],
    };

    this.cases = this.cases.map((c) => (c.id === updated.id ? updated : c));
    return of(structuredClone(updated));
  }

  loadEvidencePreview(
    caseId: string,
    fileId: string,
  ): Observable<VerificationEvidencePreviewResult> {
    if (!this.isMockExecutionAllowed()) {
      return this.mockDisabledError();
    }

    const foundCase = this.cases.find((c) => c.id === caseId);
    if (!foundCase) {
      return this.problemError(404, 'CASE_NOT_FOUND', 'Verification case not found.');
    }

    for (const pkg of foundCase.evidenceHistory) {
      const file = pkg.files.find((f) => f.fileId === fileId);
      if (file) {
        switch (file.status) {
          case 'Missing':
            return this.problemError(
              404,
              'EVIDENCE_MISSING',
              file.failureHint || 'Evidence document object is missing from private storage.',
            );
          case 'DeniedAccess':
            return this.problemError(
              403,
              'EVIDENCE_ACCESS_DENIED',
              file.failureHint || 'Access denied to this verification document.',
            );
          case 'ExpiredAccess':
            return this.problemError(
              410,
              'EVIDENCE_GRANT_EXPIRED',
              file.failureHint || 'Short-lived document access grant expired.',
            );
          case 'Unsupported':
            return this.problemError(
              415,
              'EVIDENCE_UNSUPPORTED_FORMAT',
              file.failureHint || `Unsupported format ${file.fileFormat} for inline preview.`,
            );
          case 'Available':
            return of({
              fileId: file.fileId,
              docType: file.docType,
              fileName: file.fileName,
              fileFormat: file.fileFormat,
              sizeLabel: file.sizeLabel,
              version: pkg.version,
              uploadedAtUtc: file.uploadedAtUtc,
              summaryText:
                file.previewSummary ||
                `Sample development dossier preview for ${file.docType} (${file.fileName}).`,
              disclaimer:
                'Development fixture preview only. Authoritative document grants originate from Dev2 short-lived storage endpoints.',
              grantExpiresAtUtc: new Date(Date.now() + 300_000).toISOString(),
            });
        }
      }
    }

    return this.problemError(404, 'EVIDENCE_NOT_FOUND', 'Requested evidence file not found.');
  }

  setLandingVisibility(
    organisationId: string,
    featured: boolean,
  ): Observable<{ orgId: string; featuredOnLanding: boolean }> {
    if (!this.isMockExecutionAllowed()) {
      return this.mockDisabledError();
    }
    const matching = this.cases.find((c) => c.orgId === organisationId);
    if (matching && featured && matching.verificationState !== 'Verified') {
      return this.problemError(
        400,
        'ORG_NOT_VERIFIED',
        'Only Verified contractor organisations can be featured on the public Landing Page.',
      );
    }
    this.cases = this.cases.map((c) =>
      c.orgId === organisationId ? { ...c, featuredOnLanding: featured } : c,
    );
    return of({ orgId: organisationId, featuredOnLanding: featured });
  }

  private mockDisabledError<T>(): Observable<T> {
    return this.problemError(
      403,
      'MOCK_GOVERNANCE_DISABLED',
      'Development verification fixtures cannot execute in production builds.',
    );
  }

  private problemError<T>(status: number, errorCode: string, detail: string): Observable<T> {
    return throwError(
      () =>
        new ApiProblemError({
          type: 'https://buildzync.example/problems/verification',
          title: 'Verification operation blocked',
          status,
          detail,
          errorCode,
        }),
    );
  }
}
