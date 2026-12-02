import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { problemDetailsInterceptor } from '../../../core/interceptors/problem-details.interceptor';
import { ApiProblemError } from '../../../core/models/problem-details.model';
import { HttpUsersRepository } from './http-users.repository';

describe('HttpUsersRepository (Provisional M7-03 Contract)', () => {
  let repo: HttpUsersRepository;
  let httpMock: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([problemDetailsInterceptor])),
        provideHttpClientTesting(),
        HttpUsersRepository,
      ],
    });
    repo = TestBed.inject(HttpUsersRepository);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('sends server-aligned query params for directory search, filters, sorting, and pagination', async () => {
    const pending = firstValueFrom(
      repo.queryUsers({
        search: 'Apex',
        roleFilter: 'ContractorPM',
        stateFilter: 'Active',
        sortBy: 'nameAsc',
        page: 2,
        pageSize: 6,
      }),
    );

    const req = httpMock.expectOne(
      (r) =>
        r.url === '/v1/admin/users' &&
        r.params.get('page') === '2' &&
        r.params.get('pageSize') === '6' &&
        r.params.get('sortBy') === 'nameAsc' &&
        r.params.get('search') === 'Apex' &&
        r.params.get('role') === 'ContractorPM' &&
        r.params.get('state') === 'Active',
    );
    expect(req.request.method).toBe('GET');
    req.flush({
      pageResult: {
        items: [],
        totalCount: 0,
        page: 2,
        pageSize: 6,
        totalPages: 1,
        hasPrevious: true,
        hasNext: false,
      },
      counts: {
        total: 0,
        owners: 0,
        contractors: 0,
        staff: 0,
        active: 0,
        pending: 0,
        suspended: 0,
      },
    });

    const result = await pending;
    expect(result.pageResult.page).toBe(2);
  });

  it('sends If-Match headers on suspendUser and reactivateUser and propagates RFC 7807 conflicts', async () => {
    const suspendPending = firstValueFrom(
      repo.suspendUser({
        targetUserId: 'USR-PM-201',
        actorAdminId: 'adm-1',
        policyRef: 'SEC-2026-001',
        reason: 'Repeated compliance breach.',
        expectedRowVersion: 3,
      }),
    );

    const suspendReq = httpMock.expectOne('/v1/admin/users/USR-PM-201/restrict');
    expect(suspendReq.request.method).toBe('POST');
    expect(suspendReq.request.headers.get('If-Match')).toBe('"3"');
    expect(suspendReq.request.body.policyRef).toBe('SEC-2026-001');
    suspendReq.flush({ user: { userId: 'USR-PM-201', accountState: 'Suspended' } });

    const suspended = await suspendPending;
    expect(suspended.user.accountState).toBe('Suspended');

    const conflictPending = firstValueFrom(
      repo.reactivateUser({
        targetUserId: 'USR-PM-201',
        reason: 'Clearance verified.',
        expectedRowVersion: 2,
      }),
    );

    const reactivateReq = httpMock.expectOne('/v1/admin/users/USR-PM-201/reactivate');
    expect(reactivateReq.request.method).toBe('POST');
    expect(reactivateReq.request.headers.get('If-Match')).toBe('"2"');
    reactivateReq.flush(
      {
        type: 'https://buildzync.example/problems/conflict',
        title: 'Conflict',
        status: 409,
        detail: 'Stale rowVersion.',
      },
      { status: 409, statusText: 'Conflict' },
    );

    await expect(conflictPending).rejects.toBeInstanceOf(ApiProblemError);
  });

  it('maps UI STAFF role filter to backend SiteSupervisor category query parameter', async () => {
    const pending = firstValueFrom(
      repo.queryUsers({
        search: '',
        roleFilter: 'STAFF',
        stateFilter: 'ALL',
        sortBy: 'registeredAtDesc',
        page: 1,
        pageSize: 6,
      }),
    );

    const req = httpMock.expectOne(
      (r) => r.url === '/v1/admin/users' && r.params.get('role') === 'SiteSupervisor',
    );
    req.flush({
      pageResult: { items: [], totalCount: 0, page: 1, pageSize: 6, totalPages: 1, hasPrevious: false, hasNext: false },
      counts: { total: 0, owners: 0, contractors: 0, staff: 0, active: 0, pending: 0, suspended: 0 },
    });

    await pending;
  });
});
