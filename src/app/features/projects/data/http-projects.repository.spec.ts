import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { problemDetailsInterceptor } from '../../../core/interceptors/problem-details.interceptor';
import { ApiProblemError } from '../../../core/models/problem-details.model';
import { HttpProjectsRepository } from './http-projects.repository';

describe('HttpProjectsRepository (Provisional M7-04 / GAP-ADM-03 / GAP-ADM-13)', () => {
  let repo: HttpProjectsRepository;
  let httpMock: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([problemDetailsInterceptor])),
        provideHttpClientTesting(),
        HttpProjectsRepository,
      ],
    });
    repo = TestBed.inject(HttpProjectsRepository);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('requests bounded server-side filtered and paginated metadata projections', async () => {
    const pending = firstValueFrom(
      repo.queryProjects({
        search: 'Nawala',
        lifecycleStatus: 'Active',
        district: 'Colombo',
        page: 1,
        pageSize: 6,
      }),
    );

    const req = httpMock.expectOne(
      (r) =>
        r.url === '/v1/admin/projects' &&
        r.params.get('status') === 'Active' &&
        r.params.get('district') === 'Colombo' &&
        r.params.get('search') === 'Nawala' &&
        r.params.get('page') === '1' &&
        r.params.get('pageSize') === '6',
    );
    expect(req.request.method).toBe('GET');
    req.flush({
      pageResult: {
        items: [],
        totalCount: 0,
        page: 1,
        pageSize: 6,
        totalPages: 1,
        hasPrevious: false,
        hasNext: false,
      },
      counts: { total: 0, draft: 0, tendering: 0, active: 0, onHold: 0, completed: 0 },
      availableDistricts: [],
    });

    const res = await pending;
    expect(res.pageResult.page).toBe(1);
  });

  it('requests metadata-only project detail and normalizes 403/404 ProblemDetails', async () => {
    const errPending = firstValueFrom(repo.getProjectDetail('PRJ-2026-999'));
    const req = httpMock.expectOne('/v1/admin/projects/PRJ-2026-999');
    expect(req.request.method).toBe('GET');
    req.flush(
      {
        type: 'https://buildzync.example/problems/forbidden',
        title: 'Forbidden',
        status: 403,
        detail: 'MFA Admin session required.',
      },
      { status: 403, statusText: 'Forbidden' },
    );

    await expect(errPending).rejects.toBeInstanceOf(ApiProblemError);
  });
});
