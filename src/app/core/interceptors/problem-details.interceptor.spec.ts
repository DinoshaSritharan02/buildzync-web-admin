import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { ApiProblemError } from '../models/problem-details.model';
import { AdminSessionService } from '../services/admin-session.service';
import { LoadingStateService } from '../services/loading-state.service';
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
});
