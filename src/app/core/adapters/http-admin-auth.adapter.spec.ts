import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { getTestBed, TestBed } from '@angular/core/testing';
import { BrowserTestingModule, platformBrowserTesting } from '@angular/platform-browser/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ADMIN_API_ENDPOINTS } from '../config/api-endpoints';
import { AdminSessionContext } from '../models/admin-auth.model';
import { HttpAdminAuthAdapter } from './http-admin-auth.adapter';

const ANGULAR_TESTBED_SETUP = Symbol.for('@angular/cli/testbed-setup');
if (!(globalThis as any)[ANGULAR_TESTBED_SETUP]) {
  (globalThis as any)[ANGULAR_TESTBED_SETUP] = true;
  try {
    getTestBed().initTestEnvironment(BrowserTestingModule, platformBrowserTesting());
  } catch {
    // already initialized
  }
}

describe('HttpAdminAuthAdapter', () => {
  let adapter: HttpAdminAuthAdapter;
  let httpTestingController: HttpTestingController;

  beforeEach(() => {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        HttpAdminAuthAdapter,
      ],
    });

    adapter = TestBed.inject(HttpAdminAuthAdapter);
    httpTestingController = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpTestingController.verify();
  });

  it('bootstrapCsrf issues GET /v1/auth/session/csrf with withCredentials: true', () => {
    adapter.bootstrapCsrf().subscribe((res) => {
      expect(res.csrfToken).toBe('admin_csrf_token_test');
    });

    const req = httpTestingController.expectOne(ADMIN_API_ENDPOINTS.auth.csrf);
    expect(req.request.method).toBe('GET');
    expect(req.request.withCredentials).toBe(true);
    req.flush({ csrfToken: 'admin_csrf_token_test' });
  });

  it('refreshSession issues POST /v1/auth/session/refresh with withCredentials: true and X-CSRF-Token', () => {
    const mockContext: AdminSessionContext = {
      userId: 'adm-001',
      email: 'admin@buildzync.lk',
      fullName: 'Super Admin',
      role: 'PlatformAdmin',
      mfaVerified: true,
      tokenVersion: 1,
      accountState: 'Active',
      expiresAtUtc: '2026-11-26T12:00:00Z',
    };

    adapter.refreshSession('admin_csrf_abc').subscribe((res) => {
      expect(res.userId).toBe('adm-001');
      expect(res.role).toBe('PlatformAdmin');
    });

    const req = httpTestingController.expectOne(ADMIN_API_ENDPOINTS.auth.refreshSession);
    expect(req.request.method).toBe('POST');
    expect(req.request.withCredentials).toBe(true);
    expect(req.request.headers.get('X-CSRF-Token')).toBe('admin_csrf_abc');
    expect(req.request.headers.get('X-BuildZync-Portal')).toBe('Admin');
    req.flush(mockContext);
  });

  it('refreshSession without CSRF token sends request with withCredentials: true and no X-CSRF-Token', () => {
    adapter.refreshSession().subscribe();

    const req = httpTestingController.expectOne(ADMIN_API_ENDPOINTS.auth.refreshSession);
    expect(req.request.method).toBe('POST');
    expect(req.request.withCredentials).toBe(true);
    expect(req.request.headers.has('X-CSRF-Token')).toBe(false);
    req.flush({});
  });

  it('signOut issues POST /v1/auth/sign-out with withCredentials: true and X-CSRF-Token', () => {
    adapter.signOut('admin_signout_csrf').subscribe();

    const req = httpTestingController.expectOne(ADMIN_API_ENDPOINTS.auth.signOut);
    expect(req.request.method).toBe('POST');
    expect(req.request.withCredentials).toBe(true);
    expect(req.request.headers.get('X-CSRF-Token')).toBe('admin_signout_csrf');
    expect(req.request.headers.get('X-BuildZync-Portal')).toBe('Admin');
    req.flush({});
  });

  it('signIn issues POST to signIn endpoint', () => {
    adapter.signIn({ email: 'admin@buildzync.lk', password: 'SecretPassword123!' }).subscribe();

    const req = httpTestingController.expectOne(ADMIN_API_ENDPOINTS.auth.signIn);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({
      email: 'admin@buildzync.lk',
      password: 'SecretPassword123!',
    });
    req.flush({ challengeId: 'chal-123', deliveryMaskedTarget: 'a***@b***.lk', expiresInSeconds: 300 });
  });

  it('verifyMfa issues POST to mfaVerify endpoint', () => {
    adapter.verifyMfa({ challengeId: 'chal-123', code: '123456' }).subscribe();

    const req = httpTestingController.expectOne(ADMIN_API_ENDPOINTS.auth.mfaVerify);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ challengeId: 'chal-123', code: '123456' });
    req.flush({});
  });
});
