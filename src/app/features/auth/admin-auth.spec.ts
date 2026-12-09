import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter, Router } from '@angular/router';
import { of, throwError } from 'rxjs';
import { ApiProblemError } from '../../core/models/problem-details.model';
import { ADMIN_AUTH_GATEWAY, AdminAuthGateway } from '../../core/ports/admin-auth.port';
import { AdminSessionService } from '../../core/services/admin-session.service';
import { AdminAuthComponent } from './admin-auth';

describe('AdminAuthComponent', () => {
  const futureUtc = (offsetMs = 3600_000) => new Date(Date.now() + offsetMs).toISOString();
  const pastUtc = () => new Date(Date.now() - 60_000).toISOString();

  function createGateway(overrides: Partial<AdminAuthGateway> = {}): AdminAuthGateway {
    return {
      signIn: () =>
        of({
          challengeId: 'chg-001',
          expiresAtUtc: futureUtc(300_000),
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
          expiresAtUtc: futureUtc(),
        }),
      resendMfaChallenge: () =>
        of({
          challengeId: 'chg-002',
          expiresAtUtc: futureUtc(300_000),
          maskedEmail: 'a***@buildzync.lk',
        }),
      refreshSession: () =>
        of({
          userId: 'adm-1',
          email: 'admin@buildzync.lk',
          fullName: 'Governance Admin',
          role: 'PlatformAdmin' as const,
          mfaVerified: true,
          tokenVersion: 1,
          expiresAtUtc: futureUtc(),
        }),
      startRecovery: () => of(void 0),
      verifyRecovery: () => of(void 0),
      completeRecovery: () => of(void 0),
      signOut: () => of(void 0),
      ...overrides,
    };
  }

  it('advances from credentials to MFA step and authenticates verified Admin session without Google social login', () => {
    const authGateway = createGateway();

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

  it('displays server ProblemDetails and expired-challenge prompt when MFA verification fails', () => {
    const authGateway = createGateway({
      verifyMfa: () =>
        throwError(
          () =>
            new ApiProblemError({
              type: 'https://buildzync.example/problems/mfa',
              title: 'MFA expired',
              status: 401,
              detail: 'Authentication challenge expired. Request a new code.',
              errorCode: 'MFA_CHALLENGE_EXPIRED',
            }),
        ),
    });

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

    expect(fixture.componentInstance.challengeExpired()).toBe(true);
    expect(fixture.nativeElement.textContent).toContain('Authentication challenge expired.');
  });

  it('blocks verification call locally when MFA challenge expiresAtUtc has passed', () => {
    let verifyCalled = false;
    const authGateway = createGateway({
      signIn: () =>
        of({
          challengeId: 'chg-expired',
          expiresAtUtc: pastUtc(),
          maskedEmail: 'a***@buildzync.lk',
        }),
      verifyMfa: () => {
        verifyCalled = true;
        return of();
      },
    });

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
    fixture.componentInstance.mfaForm.setValue({ code: '654321' });
    fixture.componentInstance.submitMfa();
    fixture.detectChanges();

    expect(verifyCalled).toBe(false);
    expect(fixture.componentInstance.challengeExpired()).toBe(true);
  });

  it('shows expired-session notice and restores safe /admin/* returnUrl after MFA', () => {
    const authGateway = createGateway();

    TestBed.configureTestingModule({
      imports: [AdminAuthComponent],
      providers: [
        provideRouter([]),
        { provide: ADMIN_AUTH_GATEWAY, useValue: authGateway },
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: {
              queryParamMap: convertToParamMap({
                reason: 'session_expired',
                returnUrl: '/admin/verification',
              }),
            },
          },
        },
      ],
    });

    const router = TestBed.inject(Router);
    let navigatedTo: unknown = null;
    router.navigate = ((commands: unknown) => {
      navigatedTo = commands;
      return Promise.resolve(true);
    }) as typeof router.navigate;

    const fixture = TestBed.createComponent(AdminAuthComponent);
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('Your administrative session expired.');

    fixture.componentInstance.credentialsForm.setValue({
      email: 'admin@buildzync.lk',
      password: 'ValidPassword123',
    });
    fixture.componentInstance.submitCredentials();
    fixture.componentInstance.mfaForm.setValue({ code: '654321' });
    fixture.componentInstance.submitMfa();

    expect(navigatedTo).toEqual(['/admin/verification']);
  });

  it('renders locked and throttled states with accessible error attributes', () => {
    const authGateway = createGateway({
      signIn: ({ email }) =>
        throwError(
          () =>
            new ApiProblemError(
              email.startsWith('locked')
                ? {
                    type: 'https://buildzync.example/problems/locked',
                    title: 'Account locked',
                    status: 423,
                    detail: 'Administrator account locked by security policy.',
                    errorCode: 'ACCOUNT_LOCKED',
                  }
                : {
                    type: 'https://buildzync.example/problems/rate-limited',
                    title: 'Rate limited',
                    status: 429,
                    detail: 'Too many login attempts.',
                    errorCode: 'AUTH_THROTTLED',
                  },
            ),
        ),
    });

    TestBed.configureTestingModule({
      imports: [AdminAuthComponent],
      providers: [provideRouter([]), { provide: ADMIN_AUTH_GATEWAY, useValue: authGateway }],
    });

    const fixture = TestBed.createComponent(AdminAuthComponent);
    fixture.detectChanges();

    // Invalid empty form sets accessible aria-invalid and inline errors
    fixture.componentInstance.submitCredentials();
    fixture.detectChanges();
    const emailInput = fixture.nativeElement.querySelector('#adm-email') as HTMLInputElement;
    expect(emailInput.getAttribute('aria-invalid')).toBe('true');
    expect(fixture.nativeElement.querySelector('#adm-email-error')).toBeTruthy();

    // Locked state
    fixture.componentInstance.credentialsForm.setValue({
      email: 'locked@buildzync.lk',
      password: 'Password123!',
    });
    fixture.componentInstance.submitCredentials();
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Account Access Restricted');
    expect(fixture.nativeElement.textContent).toContain(
      'Administrator account locked by security policy.',
    );

    // Throttled state
    fixture.componentInstance.credentialsForm.setValue({
      email: 'throttled@buildzync.lk',
      password: 'Password123!',
    });
    fixture.componentInstance.submitCredentials();
    fixture.detectChanges();
    expect(fixture.componentInstance.isThrottled()).toBe(true);
    expect(fixture.nativeElement.textContent).toContain('Too many login attempts.');

    // Prevent memory leak in test runner
    fixture.destroy();
  });

  it('completes forgot-password and reset-password flow with verify-first and password mismatch guard', () => {
    let completedEmail = '';
    let verifiedCode = '';
    const authGateway = createGateway({
      verifyRecovery: (req) => {
        verifiedCode = req.recoveryCode;
        return of(void 0);
      },
      completeRecovery: (req) => {
        completedEmail = req.email;
        return of(void 0);
      },
    });

    TestBed.configureTestingModule({
      imports: [AdminAuthComponent],
      providers: [provideRouter([]), { provide: ADMIN_AUTH_GATEWAY, useValue: authGateway }],
    });

    const fixture = TestBed.createComponent(AdminAuthComponent);
    fixture.detectChanges();

    fixture.componentInstance.setStep('forgot');
    fixture.componentInstance.forgotForm.setValue({ email: 'admin@buildzync.lk' });
    fixture.componentInstance.submitForgot();
    fixture.detectChanges();

    expect(fixture.componentInstance.step()).toBe('reset-password');
    expect(fixture.componentInstance.recoveryCodeVerified()).toBe(false);

    fixture.componentInstance.resetForm.patchValue({ recoveryCode: '341528' });
    fixture.componentInstance.submitReset();
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain(
      'Verify your 6-digit recovery code before setting a new password.',
    );

    fixture.componentInstance.verifyRecoveryCode();
    fixture.detectChanges();
    expect(verifiedCode).toBe('341528');
    expect(fixture.componentInstance.recoveryCodeVerified()).toBe(true);

    fixture.componentInstance.resetForm.patchValue({
      newPassword: 'Password123',
      confirmPassword: 'Mismatch999',
    });
    fixture.componentInstance.submitReset();
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('New password and confirmation must match.');

    fixture.componentInstance.resetForm.patchValue({
      newPassword: 'Password123',
      confirmPassword: 'Password123',
    });
    fixture.componentInstance.submitReset();
    fixture.detectChanges();

    expect(completedEmail).toBe('admin@buildzync.lk');
    expect(fixture.componentInstance.step()).toBe('reset-success');
    expect(fixture.nativeElement.textContent).toContain('Password Updated');
  });
});
