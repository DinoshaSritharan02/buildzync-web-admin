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
});
