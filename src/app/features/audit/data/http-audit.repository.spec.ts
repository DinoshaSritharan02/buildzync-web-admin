import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { ADMIN_API_ENDPOINTS } from '../../../core/config/api-endpoints';
import { HttpAuditRepository } from './http-audit.repository';

describe('HttpAuditRepository (M7-09)', () => {
  let repo: HttpAuditRepository;
  let httpMock: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), HttpAuditRepository],
    });
    repo = TestBed.inject(HttpAuditRepository);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('disables dev CSV export in production HTTP mode', () => {
    expect(repo.isDevCsvExportEnabled()).toBe(false);
  });

  it('queries /v1/admin/audit-logs with filters and redacts sensitive detail metadata', async () => {
    const pagePromise = firstValueFrom(
      repo.getAuditEvents({
        category: 'access',
        search: 'chat',
        outcome: 'Denied',
        page: 1,
        pageSize: 10,
      }),
    );

    const listReq = httpMock.expectOne(
      (req) =>
        req.url === ADMIN_API_ENDPOINTS.governance.auditLogs &&
        req.params.get('category') === 'access' &&
        req.params.get('outcome') === 'Denied' &&
        req.params.get('search') === 'chat',
    );
    expect(listReq.request.method).toBe('GET');
    listReq.flush({ items: [], totalCount: 0, page: 1, pageSize: 10, totalPages: 1, hasPrevious: false, hasNext: false });
    await pagePromise;

    const detailPromise = firstValueFrom(repo.getAuditEventDetail('aud-ext-1'));
    const detailReq = httpMock.expectOne(ADMIN_API_ENDPOINTS.governance.auditLogById('aud-ext-1'));
    expect(detailReq.request.method).toBe('GET');
    detailReq.flush({
      id: 'aud-ext-1',
      category: 'signin',
      actionType: 'SIGNIN',
      actorName: 'Admin',
      actorRole: 'PlatformAdmin',
      targetEntity: 'Session',
      targetRecordId: 'S1',
      outcome: 'Success',
      correlationId: 'c1',
      summary: 'Signed in',
      timestampUtc: '2026-11-22T00:00:00Z',
      metadata: {
        policyVersion: 1,
        bearerToken: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.aaa.bbb',
        rawJwtLeak: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.ccc.ddd',
      },
    });

    const detail = await detailPromise;
    expect(detail.redactedMetadata.map((m) => m.key)).toEqual(['policyVersion']);
  });
});
