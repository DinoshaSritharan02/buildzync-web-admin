import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { forkJoin } from 'rxjs';
import { ADMIN_API_ENDPOINTS } from '../config/api-endpoints';
import { ApiProblemError } from '../models/problem-details.model';
import { ADMIN_AUTH_GATEWAY } from '../ports/admin-auth.port';
import { AdminSessionService } from '../services/admin-session.service';
import { LoadingStateService } from '../services/loading-state.service';
import { HttpAdminAuthAdapter } from '../adapters/http-admin-auth.adapter';
import { problemDetailsInterceptor } from './problem-details.interceptor';

describe('problemDetailsInterceptor', () => {
  it('attaches X-Correlation-ID and clears session on 401', () => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHttpClient(withInterceptors([problemDetailsInterceptor])),
        provideHttpClientTesting(),
      ],
    });

    const http = TestBed.inject(HttpClient);
    const httpMock = TestBed.inject(HttpTestingController);
    const sessionService = TestBed.inject(AdminSessionService);
    const loadingService = TestBed.inject(LoadingStateService);
    const router = TestBed.inject(Router);
    let navigatedTo: unknown = null;
    router.navigate = ((commands: unknown) => {
      navigatedTo = commands;
      return Promise.resolve(true);
    }) as typeof router.navigate;

    sessionService.setSession({
      userId: 'adm-1',
      email: 'admin@buildzync.lk',
      fullName: 'Governance Admin',
      role: 'PlatformAdmin',
      mfaVerified: true,
      tokenVersion: 1,
      expiresAtUtc: new Date(Date.now() + 3600_000).toISOString(),
      accessToken: 'test-token',
    });

    let capturedError: unknown = null;
    http.get('/v1/admin/dashboard').subscribe({
      error: (err) => {
        capturedError = err;
      },
    });

    const req = httpMock.expectOne('/v1/admin/dashboard');
    expect(req.request.headers.has('X-Correlation-ID')).toBe(true);
    expect(req.request.headers.get('Authorization')).toBe('Bearer test-token');

    req.flush(
      {
        type: 'https://buildzync.example/problems/unauthorized',
        title: 'Session revoked',
        status: 401,
        detail: 'Administrative session expired.',
        errorCode: 'SESSION_EXPIRED',
      },
      { status: 401, statusText: 'Unauthorized' },
    );

    expect(sessionService.hasPrivilegedAccess()).toBe(false);
    expect(loadingService.isLoading()).toBe(false);
    expect(navigatedTo).toEqual(['/admin/auth']);
    expect(capturedError instanceof ApiProblemError).toBe(true);
    expect((capturedError as ApiProblemError).problem.errorCode).toBe('SESSION_EXPIRED');

    httpMock.verify();
  });

  it('does not redirect on 401 from public credential/MFA verification endpoints', () => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHttpClient(withInterceptors([problemDetailsInterceptor])),
        provideHttpClientTesting(),
      ],
    });

    const http = TestBed.inject(HttpClient);
    const httpMock = TestBed.inject(HttpTestingController);
    const router = TestBed.inject(Router);
    let navigated = false;
    router.navigate = (() => {
      navigated = true;
      return Promise.resolve(true);
    }) as typeof router.navigate;

    let capturedError: unknown = null;
    http.post('/v1/auth/mfa/verify', { challengeId: 'c1', code: '000000' }).subscribe({
      error: (err) => {
        capturedError = err;
      },
    });

    const req = httpMock.expectOne('/v1/auth/mfa/verify');
    req.flush(
      {
        type: 'https://buildzync.example/problems/mfa',
        title: 'MFA invalid',
        status: 401,
        detail: 'Invalid authenticator code.',
        errorCode: 'MFA_CODE_INVALID',
      },
      { status: 401, statusText: 'Unauthorized' },
    );

    expect(navigated).toBe(false);
    expect(capturedError instanceof ApiProblemError).toBe(true);
    expect((capturedError as ApiProblemError).problem.errorCode).toBe('MFA_CODE_INVALID');
    httpMock.verify();
  });

  it('normalizes 403, 404, and 500 HTTP failures into ApiProblemError without clearing session', () => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHttpClient(withInterceptors([problemDetailsInterceptor])),
        provideHttpClientTesting(),
      ],
    });

    const http = TestBed.inject(HttpClient);
    const httpMock = TestBed.inject(HttpTestingController);
    const sessionService = TestBed.inject(AdminSessionService);
    const loadingService = TestBed.inject(LoadingStateService);

    sessionService.setSession({
      userId: 'adm-1',
      email: 'admin@buildzync.lk',
      fullName: 'Governance Admin',
      role: 'PlatformAdmin',
      mfaVerified: true,
      tokenVersion: 1,
      expiresAtUtc: new Date(Date.now() + 3600_000).toISOString(),
      accessToken: 'test-token',
    });

    const cases = [
      {
        url: '/v1/admin/projects',
        status: 403,
        statusText: 'Forbidden',
        body: {
          type: 'https://buildzync.example/problems/forbidden',
          title: 'Access denied',
          status: 403,
          detail: 'Private contract sums are restricted.',
          errorCode: 'ADMIN_PRIVACY_DENIED',
        },
        expectedTitle: 'Access denied',
        expectedCode: 'ADMIN_PRIVACY_DENIED',
      },
      {
        url: '/v1/admin/projects/missing-id',
        status: 404,
        statusText: 'Not Found',
        body: 'Not found',
        expectedTitle: 'Resource not found',
        expectedCode: undefined,
      },
      {
        url: '/v1/admin/dashboard',
        status: 500,
        statusText: 'Server Error',
        body: {
          status: 500,
          detail: 'Unexpected database failure.',
          traceId: 'trace-500',
        },
        expectedTitle: 'Server error',
        expectedCode: undefined,
      },
    ];

    for (const tc of cases) {
      let capturedError: unknown = null;
      http.get(tc.url).subscribe({
        error: (err) => {
          capturedError = err;
        },
      });

      const req = httpMock.expectOne(tc.url);
      req.flush(tc.body, { status: tc.status, statusText: tc.statusText });

      expect(capturedError instanceof ApiProblemError).toBe(true);
      const problem = (capturedError as ApiProblemError).problem;
      expect(problem.status).toBe(tc.status);
      expect(problem.title).toBe(tc.expectedTitle);
      expect(problem.errorCode).toBe(tc.expectedCode);
    }

    expect(sessionService.hasPrivilegedAccess()).toBe(true);
    expect(loadingService.isLoading()).toBe(false);
    httpMock.verify();
  });

  it('performs single-flight CSRF + cookie refresh once across concurrent 401s and replays with X-BuildZync-Retried', () => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHttpClient(withInterceptors([problemDetailsInterceptor])),
        provideHttpClientTesting(),
        HttpAdminAuthAdapter,
        { provide: ADMIN_AUTH_GATEWAY, useExisting: HttpAdminAuthAdapter },
      ],
    });

    const http = TestBed.inject(HttpClient);
    const httpMock = TestBed.inject(HttpTestingController);
    const sessionService = TestBed.inject(AdminSessionService);
    const futureUtc = new Date(Date.now() + 3600_000).toISOString();

    sessionService.setSession({
      userId: 'adm-1',
      email: 'admin@buildzync.lk',
      fullName: 'Governance Admin',
      role: 'PlatformAdmin',
      mfaVerified: true,
      tokenVersion: 1,
      expiresAtUtc: futureUtc,
      accessToken: 'expired-token',
    });

    let result: { dash: unknown; users: unknown } | null = null;
    forkJoin({
      dash: http.get('/v1/admin/dashboard'),
      users: http.get('/v1/admin/users'),
    }).subscribe((res) => {
      result = res;
    });

    const firstDash = httpMock.expectOne('/v1/admin/dashboard');
    const firstUsers = httpMock.expectOne('/v1/admin/users');
    expect(firstDash.request.headers.get('Authorization')).toBe('Bearer expired-token');

    firstDash.flush({ title: 'Unauthorized', status: 401 }, { status: 401, statusText: 'Unauthorized' });
    firstUsers.flush({ title: 'Unauthorized', status: 401 }, { status: 401, statusText: 'Unauthorized' });

    const csrfReq = httpMock.expectOne(ADMIN_API_ENDPOINTS.auth.csrf);
    expect(csrfReq.request.withCredentials).toBe(true);
    csrfReq.flush({ csrfToken: 'csrf-fresh-1' });

    const refreshReq = httpMock.expectOne(ADMIN_API_ENDPOINTS.auth.refreshSession);
    expect(refreshReq.request.withCredentials).toBe(true);
    expect(refreshReq.request.headers.get('X-CSRF-Token')).toBe('csrf-fresh-1');
    refreshReq.flush({
      userId: 'adm-1',
      email: 'admin@buildzync.lk',
      fullName: 'Governance Admin',
      role: 'PlatformAdmin',
      mfaVerified: true,
      tokenVersion: 1,
      accountState: 'Active',
      expiresAtUtc: futureUtc,
      accessToken: 'fresh-token-2',
    });

    const retryDash = httpMock.expectOne('/v1/admin/dashboard');
    const retryUsers = httpMock.expectOne('/v1/admin/users');
    expect(retryDash.request.headers.get('Authorization')).toBe('Bearer fresh-token-2');
    expect(retryDash.request.headers.get('X-BuildZync-Retried')).toBe('1');
    expect(retryUsers.request.headers.get('Authorization')).toBe('Bearer fresh-token-2');
    expect(retryUsers.request.headers.get('X-BuildZync-Retried')).toBe('1');

    retryDash.flush({ totalNonAdminUsers: 12 });
    retryUsers.flush({ pageResult: { items: [] } });

    expect(result).toEqual({
      dash: { totalNonAdminUsers: 12 },
      users: { pageResult: { items: [] } },
    });
    expect(sessionService.session()?.accessToken).toBe('fresh-token-2');
    httpMock.verify();
  });

  it('clears session and redirects without looping when refresh fails on 401', () => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHttpClient(withInterceptors([problemDetailsInterceptor])),
        provideHttpClientTesting(),
        HttpAdminAuthAdapter,
        { provide: ADMIN_AUTH_GATEWAY, useExisting: HttpAdminAuthAdapter },
      ],
    });

    const http = TestBed.inject(HttpClient);
    const httpMock = TestBed.inject(HttpTestingController);
    const sessionService = TestBed.inject(AdminSessionService);
    const router = TestBed.inject(Router);
    let navigatedTo: unknown = null;
    router.navigate = ((commands: unknown) => {
      navigatedTo = commands;
      return Promise.resolve(true);
    }) as typeof router.navigate;

    sessionService.setSession({
      userId: 'adm-1',
      email: 'admin@buildzync.lk',
      fullName: 'Governance Admin',
      role: 'PlatformAdmin',
      mfaVerified: true,
      tokenVersion: 1,
      expiresAtUtc: new Date(Date.now() + 3600_000).toISOString(),
      accessToken: 'expired-token',
    });

    let capturedError: unknown = null;
    http.get('/v1/admin/dashboard').subscribe({
      error: (err) => {
        capturedError = err;
      },
    });

    httpMock.expectOne('/v1/admin/dashboard').flush(
      { title: 'Expired', status: 401, errorCode: 'SESSION_EXPIRED' },
      { status: 401, statusText: 'Unauthorized' },
    );

    httpMock.expectOne(ADMIN_API_ENDPOINTS.auth.csrf).flush({ csrfToken: 'csrf-1' });
    httpMock.expectOne(ADMIN_API_ENDPOINTS.auth.refreshSession).flush(
      { title: 'Refresh revoked', status: 401, errorCode: 'REFRESH_REVOKED' },
      { status: 401, statusText: 'Unauthorized' },
    );

    expect(sessionService.hasPrivilegedAccess()).toBe(false);
    expect(navigatedTo).toEqual(['/admin/auth']);
    expect(capturedError instanceof ApiProblemError).toBe(true);
    httpMock.verify();
  });
});
