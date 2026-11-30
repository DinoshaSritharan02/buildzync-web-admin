import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { problemDetailsInterceptor } from '../../../core/interceptors/problem-details.interceptor';
import { ApiProblemError } from '../../../core/models/problem-details.model';
import { DEFAULT_VERIFICATION_SCOPE } from '../domain/verification.models';
import { HttpVerificationRepository } from './http-verification.repository';

describe('HttpVerificationRepository (Provisional M7-02 Contract)', () => {
  let repo: HttpVerificationRepository;
  let httpMock: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([problemDetailsInterceptor])),
        provideHttpClientTesting(),
        HttpVerificationRepository,
      ],
    });
    repo = TestBed.inject(HttpVerificationRepository);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('requests the provisional verification submissions queue via GET', async () => {
    const pending = firstValueFrom(repo.listCases());

    const req = httpMock.expectOne('/v1/admin/verification-submissions');
    expect(req.request.method).toBe('GET');
    req.flush([]);

    const result = await pending;
    expect(result).toEqual([]);
  });

  it('sends PATCH checklist updates with If-Match rowVersion header', async () => {
    const pending = firstValueFrom(
      repo.updateChecklistItem({
        caseId: 'VER-2026-101',
        code: 'CHK-CIDA',
        checked: true,
        notes: 'CIDA Grade C1 matched certificate',
        expectedRowVersion: 4,
      }),
    );

    const req = httpMock.expectOne('/v1/admin/verification-submissions/VER-2026-101/checklist');
    expect(req.request.method).toBe('PATCH');
    expect(req.request.headers.get('If-Match')).toBe('"4"');
    expect(req.request.body).toEqual({
      code: 'CHK-CIDA',
      checked: true,
      notes: 'CIDA Grade C1 matched certificate',
      expectedRowVersion: 4,
    });
    req.flush({ id: 'VER-2026-101', rowVersion: 5 });

    const res = await pending;
    expect(res.rowVersion).toBe(5);
  });

  it('sends POST verification decisions with If-Match rowVersion header and propagates typed RFC 7807 errors', async () => {
    const okPending = firstValueFrom(
      repo.submitDecision({
        caseId: 'VER-2026-101',
        decision: 'Verified',
        reason: 'All registration documents confirmed.',
        expectedRowVersion: 5,
        verifiedScope: DEFAULT_VERIFICATION_SCOPE,
        expiresAtUtc: '2028-11-20T23:59:59Z',
      }),
    );

    const okReq = httpMock.expectOne('/v1/admin/verification-submissions/VER-2026-101/decision');
    expect(okReq.request.method).toBe('POST');
    expect(okReq.request.headers.get('If-Match')).toBe('"5"');
    expect(okReq.request.body.decision).toBe('Verified');
    okReq.flush({ id: 'VER-2026-101', verificationState: 'Verified', rowVersion: 6 });

    const decided = await okPending;
    expect(decided.verificationState).toBe('Verified');

    // Verify 409 / 403 ProblemDetails normalization
    const conflictPending = firstValueFrom(
      repo.submitDecision({
        caseId: 'VER-2026-101',
        decision: 'Revoked',
        reason: 'Revocation audit check.',
        expectedRowVersion: 5,
      }),
    );

    const conflictReq = httpMock.expectOne(
      '/v1/admin/verification-submissions/VER-2026-101/decision',
    );
    conflictReq.flush(
      {
        type: 'https://buildzync.example/problems/conflict',
        title: 'Row version conflict',
        status: 409,
        detail: 'Case updated concurrently.',
        errorCode: 'CONCURRENCY_CONFLICT',
      },
      { status: 409, statusText: 'Conflict' },
    );

    await expect(conflictPending).rejects.toBeInstanceOf(ApiProblemError);
  });

  it('requests short-lived evidence previews using encoded caseId and fileId segments', async () => {
    const pending = firstValueFrom(repo.loadEvidencePreview('VER/101', 'file 1'));

    const req = httpMock.expectOne(
      '/v1/admin/verification-submissions/VER%2F101/evidence/file%201/preview',
    );
    expect(req.request.method).toBe('GET');
    req.flush({
      fileId: 'file 1',
      docType: 'BRN Certificate',
      fileName: 'doc.pdf',
      fileFormat: 'PDF',
      sizeLabel: '1.1 MB',
      version: 2,
      uploadedAtUtc: '2026-11-18T08:30:00Z',
      summaryText: 'Sample',
      disclaimer: 'Grant preview',
      grantExpiresAtUtc: '2026-11-18T08:35:00Z',
    });

    const preview = await pending;
    expect(preview.fileName).toBe('doc.pdf');
  });
});
