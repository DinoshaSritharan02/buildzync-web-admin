import { Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { finalize } from 'rxjs';
import {
  AdminAuthStep,
  AdminMfaChallenge,
  DEFAULT_ADMIN_LANDING_ROUTE,
  isUtcTimestampExpired,
  sanitizeAdminReturnUrl,
} from '../../core/models/admin-auth.model';
import { ApiProblemError } from '../../core/models/problem-details.model';
import { ADMIN_AUTH_GATEWAY } from '../../core/ports/admin-auth.port';
import { AdminSessionService } from '../../core/services/admin-session.service';
import { ToastService } from '../../core/services/toast.service';
import { BzIconComponent } from '../../shared/components/bz-icon/bz-icon';

@Component({
  selector: 'app-admin-auth',
  standalone: true,
  imports: [ReactiveFormsModule, BzIconComponent],
  templateUrl: './admin-auth.html',
  styleUrl: './admin-auth.scss',
})
export class AdminAuthComponent implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly authGateway = inject(ADMIN_AUTH_GATEWAY);
  private readonly sessionService = inject(AdminSessionService);
  private readonly toastService = inject(ToastService);

  readonly step = signal<AdminAuthStep>('credentials');
  readonly showPassword = signal(false);
  readonly submitting = signal(false);
  readonly errorBanner = signal('');
  readonly infoBanner = signal('');
  readonly lockedNotice = signal('');
  readonly sessionLimitReached = signal(false);
  readonly challenge = signal<AdminMfaChallenge | null>(null);
  readonly challengeExpired = signal(false);
  readonly resendCooldownSeconds = signal(0);
  readonly retryCooldownSeconds = signal(0);
  readonly returnUrl = signal(DEFAULT_ADMIN_LANDING_ROUTE);

  readonly isThrottled = computed(() => this.retryCooldownSeconds() > 0);
  readonly canResendChallenge = computed(
    () => !this.submitting() && this.resendCooldownSeconds() === 0 && !this.isThrottled(),
  );

  private timerId: ReturnType<typeof setInterval> | null = null;

  readonly credentialsForm = this.fb.nonNullable.group({
    email: ['', [Validators.required, Validators.email]],
    password: ['', [Validators.required]],
  });

  readonly mfaForm = this.fb.nonNullable.group({
    code: ['', [Validators.required, Validators.pattern(/^\d{6}$/)]],
  });

  readonly forgotForm = this.fb.nonNullable.group({
    email: ['', [Validators.required, Validators.email]],
  });

  readonly resetForm = this.fb.nonNullable.group({
    recoveryCode: ['', [Validators.required, Validators.minLength(6)]],
    newPassword: [
      '',
      [Validators.required, Validators.minLength(8), Validators.pattern(/^(?=.*[A-Za-z])(?=.*\d).+$/)],
    ],
    confirmPassword: ['', [Validators.required, Validators.minLength(8)]],
  });

  constructor() {
    this.destroyRef.onDestroy(() => this.stopCooldownTimer());
  }

  ngOnInit(): void {
    const query = this.route.snapshot.queryParamMap;
    this.returnUrl.set(sanitizeAdminReturnUrl(query.get('returnUrl')));

    const reason = query.get('reason');
    if (reason === 'session_expired') {
      this.errorBanner.set(
        'Your administrative session expired. Re-authenticate with your credentials and MFA.',
      );
    } else if (reason === 'access_denied') {
      this.errorBanner.set(
        'Access denied. Only an MFA-verified Platform Admin session can open governance views.',
      );
    } else if (query.get('mfa') === 'required') {
      this.infoBanner.set('Mandatory Platform Admin credentials and 6-digit MFA are required.');
    }
  }

  submitCredentials(): void {
    if (this.isThrottled()) {
      return;
    }

    if (this.credentialsForm.invalid) {
      this.credentialsForm.markAllAsTouched();
      this.errorBanner.set('Enter a valid administrator email and password.');
      return;
    }

    this.clearAlerts();
    this.submitting.set(true);

    const { email, password } = this.credentialsForm.getRawValue();
    this.authGateway
      .signIn({ email, password })
      .pipe(finalize(() => this.submitting.set(false)))
      .subscribe({
        next: (challenge) => {
          this.applyMfaChallenge(challenge);
          this.mfaForm.reset({ code: '' });
          this.step.set('mfa');
        },
        error: (err: unknown) => {
          this.handleAuthProblem(err, 'Unable to verify administrator credentials.');
        },
      });
  }

  submitMfa(replaceOldestSession = false): void {
    if (this.isThrottled()) {
      return;
    }

    const activeChallenge = this.challenge();
    if (!activeChallenge || this.isChallengeTimestampExpired(activeChallenge.expiresAtUtc)) {
      this.challengeExpired.set(true);
      this.errorBanner.set('Authentication challenge missing or expired. Request a new code or sign in again.');
      if (!activeChallenge) {
        this.step.set('credentials');
      }
      return;
    }

    if (this.mfaForm.invalid) {
      this.mfaForm.markAllAsTouched();
      this.errorBanner.set('Enter the 6-digit verification code from your authenticator app.');
      return;
    }

    this.clearAlerts();
    this.submitting.set(true);

    const { code } = this.mfaForm.getRawValue();
    this.authGateway
      .verifyMfa({
        challengeId: activeChallenge.challengeId,
        code,
        ...(replaceOldestSession ? { replaceOldestSession: true } : {}),
      })
      .pipe(finalize(() => this.submitting.set(false)))
      .subscribe({
        next: (session) => {
          this.sessionService.setSession(session);
          if (!this.sessionService.hasPrivilegedAccess()) {
            this.errorBanner.set('Server did not grant an active MFA-verified Platform Admin session.');
            return;
          }
          this.stopCooldownTimer();
          this.toastService.show('MFA verified', 'Platform Admin session established.', 'success');
          void this.router.navigate([this.returnUrl()]);
        },
        error: (err: unknown) => {
          this.handleAuthProblem(err, 'Invalid or expired MFA verification code.');
        },
      });
  }

  resendMfa(): void {
    const activeChallenge = this.challenge();
    if (!activeChallenge || !this.canResendChallenge()) {
      return;
    }

    this.clearAlerts();
    this.submitting.set(true);
    this.authGateway
      .resendMfaChallenge(activeChallenge.challengeId)
      .pipe(finalize(() => this.submitting.set(false)))
      .subscribe({
        next: (updated) => {
          this.applyMfaChallenge(updated);
          this.infoBanner.set('A refreshed MFA challenge has been issued.');
        },
        error: (err: unknown) => {
          this.handleAuthProblem(err, 'Unable to resend MFA challenge.');
        },
      });
  }

  submitForgot(): void {
    if (this.forgotForm.invalid) {
      this.forgotForm.markAllAsTouched();
      this.errorBanner.set('Enter a valid administrator email address.');
      return;
    }
    this.clearAlerts();
    this.submitting.set(true);
    this.authGateway
      .startRecovery(this.forgotForm.getRawValue())
      .pipe(finalize(() => this.submitting.set(false)))
      .subscribe({
        next: () => {
          this.step.set('reset-password');
        },
        error: (err: unknown) => {
          this.handleAuthProblem(err, 'Unable to initiate account recovery.');
        },
      });
  }

  submitReset(): void {
    if (this.resetForm.invalid) {
      this.resetForm.markAllAsTouched();
      this.errorBanner.set(
        'Enter your 6+ character recovery code and a new password (8+ chars with letters and numbers).',
      );
      return;
    }
    const { recoveryCode, newPassword, confirmPassword } = this.resetForm.getRawValue();
    if (newPassword !== confirmPassword) {
      this.errorBanner.set('New password and confirmation must match.');
      return;
    }
    this.clearAlerts();
    this.submitting.set(true);
    this.authGateway
      .completeRecovery({
        email: this.forgotForm.getRawValue().email,
        recoveryCode,
        newPassword,
      })
      .pipe(finalize(() => this.submitting.set(false)))
      .subscribe({
        next: () => this.step.set('reset-success'),
        error: (err: unknown) => {
          this.handleAuthProblem(err, 'Unable to reset password.');
        },
      });
  }

  setStep(nextStep: AdminAuthStep): void {
    this.clearAlerts();
    if (nextStep === 'credentials') {
      this.challenge.set(null);
      this.challengeExpired.set(false);
      this.resendCooldownSeconds.set(0);
    }
    this.step.set(nextStep);
  }

  private applyMfaChallenge(challenge: AdminMfaChallenge): void {
    this.challenge.set(challenge);
    this.challengeExpired.set(this.isChallengeTimestampExpired(challenge.expiresAtUtc));
    const resendWait = this.secondsUntilUtc(challenge.resendAvailableAtUtc);
    this.resendCooldownSeconds.set(resendWait);
    this.ensureCooldownTimer();
  }

  private handleAuthProblem(err: unknown, fallback: string): void {
    if (!(err instanceof ApiProblemError)) {
      this.errorBanner.set(fallback);
      return;
    }

    const { status, errorCode, detail, title } = err.problem;
    const message = detail || title || fallback;

    if (
      status === 423 ||
      errorCode === 'ACCOUNT_LOCKED' ||
      errorCode === 'ACCOUNT_SUSPENDED'
    ) {
      this.lockedNotice.set(message);
      this.errorBanner.set('');
      return;
    }

    if (status === 429 || errorCode === 'AUTH_THROTTLED' || errorCode === 'MFA_THROTTLED') {
      this.retryCooldownSeconds.set(30);
      this.ensureCooldownTimer();
      this.errorBanner.set(message);
      return;
    }

    if (errorCode === 'MFA_CHALLENGE_EXPIRED' || errorCode === 'MFA_CHALLENGE_INVALID') {
      this.challengeExpired.set(true);
    }

    if (
      errorCode === 'SESSION_ACTIVE_FAMILY_LIMIT_REACHED' ||
      /active family limit reached|session limit exceeded/i.test(message)
    ) {
      this.sessionLimitReached.set(true);
    }

    this.errorBanner.set(message);
  }

  private clearAlerts(): void {
    this.errorBanner.set('');
    this.infoBanner.set('');
    this.lockedNotice.set('');
    this.sessionLimitReached.set(false);
  }

  private isChallengeTimestampExpired(isoUtc: string): boolean {
    if (!isoUtc || !isoUtc.trim()) {
      return false;
    }
    return isUtcTimestampExpired(isoUtc);
  }

  private secondsUntilUtc(isoUtc: string | undefined): number {
    if (!isoUtc || !isoUtc.trim()) {
      return 0;
    }
    const diffMs = Date.parse(isoUtc) - Date.now();
    if (Number.isNaN(diffMs) || diffMs <= 0) {
      return 0;
    }
    return Math.ceil(diffMs / 1000);
  }

  private ensureCooldownTimer(): void {
    if (this.resendCooldownSeconds() === 0 && this.retryCooldownSeconds() === 0) {
      return;
    }
    if (this.timerId !== null) {
      return;
    }
    this.timerId = setInterval(() => {
      if (this.resendCooldownSeconds() > 0) {
        this.resendCooldownSeconds.update((s) => Math.max(0, s - 1));
      }
      if (this.retryCooldownSeconds() > 0) {
        this.retryCooldownSeconds.update((s) => Math.max(0, s - 1));
      }
      if (this.resendCooldownSeconds() === 0 && this.retryCooldownSeconds() === 0) {
        this.stopCooldownTimer();
      }
    }, 1000);
  }

  private stopCooldownTimer(): void {
    if (this.timerId !== null) {
      clearInterval(this.timerId);
      this.timerId = null;
    }
  }
}
