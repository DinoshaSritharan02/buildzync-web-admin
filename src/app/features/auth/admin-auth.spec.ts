import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { of, throwError } from 'rxjs';
import { ApiProblemError } from '../../core/models/problem-details.model';
import { ADMIN_AUTH_GATEWAY } from '../../core/ports/admin-auth.port';
import { AdminSessionService } from '../../core/services/admin-session.service';
import { AdminAuthComponent } from './admin-auth';

describe('AdminAuthComponent', () => {
  it('advances from credentials to MFA step and authenticates verified Admin session without Google social login', () => {
    const authGateway = {
      signIn: () =>
        of({
          challengeId: 'chg-001',
          expiresAtUtc: '2026-11-19T12:00:00Z',
          maskedEmail: 'a***@buildzync.lk',
        }),
      verifyMfa: () =>
        of({
          userId: 'adm-1',
          email: 'admin@buildzync.lk',
          fullName: 'Governance Admin',
          role: 'PlatformAdmin' as const,
          mfaVerified: true,
          tokenVersion: 1,
          expiresAtUtc: '2026-11-19T13:00:00Z',
        }),
      resendMfaChallenge: () =>
        of({ challengeId: 'chg-002', expiresAtUtc: '', maskedEmail: 'a***@buildzync.lk' }),
      startRecovery: () => of(void 0),
      completeRecovery: () => of(void 0),
      signOut: () => of(void 0),
    };

    TestBed.configureTestingModule({
      imports: [AdminAuthComponent],
      providers: [provideRouter([]), { provide: ADMIN_AUTH_GATEWAY, useValue: authGateway }],
    });

    const router = TestBed.inject(Router);
    let navigatedTo: unknown = null;
    router.navigate = ((commands: unknown) => {
      navigatedTo = commands;
      return Promise.resolve(true);
    }) as typeof router.navigate;

    const sessionService = TestBed.inject(AdminSessionService);
    const fixture = TestBed.createComponent(AdminAuthComponent);
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).not.toContain('Continue with Google');
    expect(fixture.nativeElement.textContent).not.toContain('123456');

    fixture.componentInstance.credentialsForm.setValue({
      email: 'admin@buildzync.lk',
      password: 'ValidPassword123',
    });
    fixture.componentInstance.submitCredentials();
    fixture.detectChanges();

    expect(fixture.componentInstance.step()).toBe('mfa');

    fixture.componentInstance.mfaForm.setValue({ code: '654321' });
    fixture.componentInstance.submitMfa();
    fixture.detectChanges();

    expect(sessionService.hasPrivilegedAccess()).toBe(true);
    expect(navigatedTo).toEqual(['/admin/dashboard']);
  });

  it('displays server ProblemDetails error when MFA verification fails', () => {
    const authGateway = {
      signIn: () =>
        of({
          challengeId: 'chg-001',
          expiresAtUtc: '2026-11-19T12:00:00Z',
          maskedEmail: 'a***@buildzync.lk',
        }),
      verifyMfa: () =>
        throwError(
          () =>
            new ApiProblemError({
              type: 'https://buildzync.example/problems/mfa',
              title: 'MFA expired',
              status: 401,
              detail: 'Authentication challenge expired. Request a new code.',
            }),
        ),
      resendMfaChallenge: () =>
        of({ challengeId: 'chg-002', expiresAtUtc: '', maskedEmail: 'a***@buildzync.lk' }),
      startRecovery: () => of(void 0),
      completeRecovery: () => of(void 0),
      signOut: () => of(void 0),
    };

    TestBed.configureTestingModule({
      imports: [AdminAuthComponent],
      providers: [provideRouter([]), { provide: ADMIN_AUTH_GATEWAY, useValue: authGateway }],
    });

    const fixture = TestBed.createComponent(AdminAuthComponent);
    fixture.detectChanges();
    fixture.componentInstance.credentialsForm.setValue({
      email: 'admin@buildzync.lk',
      password: 'ValidPassword123',
    });
    fixture.componentInstance.submitCredentials();
    fixture.componentInstance.mfaForm.setValue({ code: '999999' });
    fixture.componentInstance.submitMfa();
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('Authentication challenge expired.');
  });
});
