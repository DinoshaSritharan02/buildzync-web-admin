import { Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { finalize, startWith } from 'rxjs';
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

export type AdminHudMode = 'idle' | 'verifying' | 'mfa' | 'alert' | 'recovery' | 'success';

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
  readonly showResetNewPw = signal(false);
  readonly showResetConfirmPw = signal(false);
  readonly recoveryCodeVerified = signal(false);
  readonly submitting = signal(false);
  readonly errorBanner = signal('');
  readonly infoBanner = signal('');
  readonly lockedNotice = signal('');
  readonly sessionLimitReached = signal(false);
  readonly challenge = signal<AdminMfaChallenge | null>(null);
  readonly challengeExpired = signal(false);
  readonly resendCooldownSeconds = signal(0);
  readonly retryCooldownSeconds = signal(0);
  readonly mfaRemainingSeconds = signal(0);
  readonly mfaTotalSeconds = signal(300);
  readonly shakeTrigger = signal(0);
  readonly cardSpotX = signal('50%');
  readonly cardSpotY = signal('0%');
  readonly returnUrl = signal(DEFAULT_ADMIN_LANDING_ROUTE);

  readonly otpSlots = [0, 1, 2, 3, 4, 5] as const;

  readonly isThrottled = computed(() => this.retryCooldownSeconds() > 0);
  readonly canResendChallenge = computed(
    () => !this.submitting() && this.resendCooldownSeconds() === 0 && !this.isThrottled(),
  );

  readonly hudMode = computed<AdminHudMode>(() => {
    if (this.lockedNotice() || this.errorBanner()) {
      return 'alert';
    }
    if (this.submitting()) {
      return 'verifying';
    }
    switch (this.step()) {
      case 'mfa':
        return 'mfa';
      case 'forgot':
      case 'reset-password':
        return 'recovery';
      case 'reset-success':
        return 'success';
      default:
        return 'idle';
    }
  });

  readonly hudTelemetryLabel = computed(() => {
    switch (this.hudMode()) {
      case 'verifying':
        return 'VERIFYING ADMIN IDENTITY';
      case 'mfa':
        return this.mfaRemainingSeconds() > 0
          ? `MFA WINDOW • ${this.formatCountdown(this.mfaRemainingSeconds())}`
          : 'AWAITING TOTP VERIFICATION';
      case 'alert':
        return 'SECURITY INTERLOCK ACTIVE';
      case 'recovery':
        return 'ENCRYPTED RECOVERY CHANNEL';
      case 'success':
        return 'CREDENTIALS UPDATED';
      default:
        return 'ENCRYPTED TELEMETRY';
    }
  });

  readonly mfaExpiryProgressPct = computed(() => {
    const total = this.mfaTotalSeconds();
    if (total <= 0) {
      return 0;
    }
    return Math.min(100, Math.max(0, Math.round((this.mfaRemainingSeconds() / total) * 100)));
  });

  readonly mfaCountdownText = computed(() => this.formatCountdown(this.mfaRemainingSeconds()));
  readonly throttleProgressPct = computed(() =>
    Math.min(100, Math.max(0, Math.round((this.retryCooldownSeconds() / 30) * 100))),
  );

  private timerId: ReturnType<typeof setInterval> | null = null;
  private shakeTimerId: ReturnType<typeof setTimeout> | null = null;

  readonly credentialsForm = this.fb.nonNullable.group({
    email: ['', [Validators.required, Validators.email]],
    password: ['', [Validators.required]],
  });

  readonly mfaForm = this.fb.nonNullable.group({
    code: ['', [Validators.required, Validators.pattern(/^\d{6}$/)]],
  });

  readonly mfaCode = toSignal(
    this.mfaForm.controls.code.valueChanges.pipe(startWith('')),
    { initialValue: '' },
  );

  readonly forgotForm = this.fb.nonNullable.group({
    email: ['', [Validators.required, Validators.email]],
  });

  readonly resetForm = this.fb.nonNullable.group({
    recoveryCode: ['', [Validators.required, Validators.pattern(/^\d{6}$/)]],
    newPassword: [
      '',
      [Validators.required, Validators.minLength(8), Validators.pattern(/^(?=.*[A-Za-z])(?=.*\d).+$/)],
    ],
    confirmPassword: ['', [Validators.required, Validators.minLength(8)]],
  });

  readonly resetNewPw = toSignal(
    this.resetForm.controls.newPassword.valueChanges.pipe(startWith('')),
    { initialValue: '' },
  );

  readonly resetConfirmPw = toSignal(
    this.resetForm.controls.confirmPassword.valueChanges.pipe(startWith('')),
    { initialValue: '' },
  );

  readonly pwChecks = computed(() => {
    const pw = this.resetNewPw();
    const confirm = this.resetConfirmPw();
    return {
      minLen: pw.length >= 8,
      hasLetter: /[A-Za-z]/.test(pw),
      hasNumber: /\d/.test(pw),
      matches: pw.length > 0 && pw === confirm,
    };
  });

  constructor() {
    this.destroyRef.onDestroy(() => {
      this.stopCooldownTimer();
      if (this.shakeTimerId !== null) {
        clearTimeout(this.shakeTimerId);
      }
    });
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

  onCardPointerMove(event: PointerEvent): void {
    const target = event.currentTarget as HTMLElement | null;
    if (!target) {
      return;
    }
    const rect = target.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) {
      return;
    }
    this.cardSpotX.set(`${Math.round(event.clientX - rect.left)}px`);
    this.cardSpotY.set(`${Math.round(event.clientY - rect.top)}px`);
  }

  onMfaInput(event: Event): void {
    const input = event.target as HTMLInputElement;
    const prevLength = this.mfaCode().length;
    const sanitized = input.value.replace(/\D/g, '').slice(0, 6);
    if (sanitized !== input.value) {
      input.value = sanitized;
    }
    if (sanitized !== this.mfaForm.controls.code.value) {
      this.mfaForm.controls.code.setValue(sanitized);
    }
    if (
      sanitized.length === 6 &&
      prevLength < 6 &&
      !this.submitting() &&
      !this.isThrottled() &&
      this.challenge() &&
      !this.challengeExpired()
    ) {
      this.submitMfa();
    }
  }

  submitCredentials(): void {
    if (this.isThrottled()) {
      return;
    }

    if (this.credentialsForm.invalid) {
      this.credentialsForm.markAllAsTouched();
      this.errorBanner.set('Enter a valid administrator email and password.');
      this.triggerShake();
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
      this.triggerShake();
      if (!activeChallenge) {
        this.step.set('credentials');
      }
      return;
    }

    if (this.mfaForm.invalid) {
      this.mfaForm.markAllAsTouched();
      this.errorBanner.set('Enter the 6-digit verification code from your authenticator app.');
      this.triggerShake();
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
            this.triggerShake();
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
          this.mfaForm.reset({ code: '' });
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
      this.triggerShake();
      return;
    }
    this.clearAlerts();
    this.submitting.set(true);
    this.authGateway
      .startRecovery(this.forgotForm.getRawValue())
      .pipe(finalize(() => this.submitting.set(false)))
      .subscribe({
        next: () => {
          this.recoveryCodeVerified.set(false);
          this.showResetNewPw.set(false);
          this.showResetConfirmPw.set(false);
          this.resetForm.reset({
            recoveryCode: '',
            newPassword: '',
            confirmPassword: '',
          });
          this.step.set('reset-password');
          this.infoBanner.set(
            '6-digit recovery code sent. Verify the code before setting a new password.',
          );
        },
        error: (err: unknown) => {
          this.handleAuthProblem(err, 'Unable to initiate account recovery.');
        },
      });
  }

  verifyRecoveryCode(): void {
    const codeCtrl = this.resetForm.controls.recoveryCode;
    if (codeCtrl.invalid) {
      codeCtrl.markAsTouched();
      this.errorBanner.set('Enter the 6-digit recovery code.');
      this.triggerShake();
      return;
    }
    this.clearAlerts();
    this.submitting.set(true);
    this.authGateway
      .verifyRecovery({
        email: this.forgotForm.getRawValue().email,
        recoveryCode: codeCtrl.value,
      })
      .pipe(finalize(() => this.submitting.set(false)))
      .subscribe({
        next: () => {
          this.recoveryCodeVerified.set(true);
          this.infoBanner.set(
            'Recovery code verified. Set a new password that is different from your current one.',
          );
        },
        error: (err: unknown) => {
          this.recoveryCodeVerified.set(false);
          this.handleAuthProblem(err, 'Unable to verify recovery code.');
        },
      });
  }

  submitReset(): void {
    if (!this.recoveryCodeVerified()) {
      this.errorBanner.set('Verify your 6-digit recovery code before setting a new password.');
      this.triggerShake();
      return;
    }
    if (this.resetForm.invalid) {
      this.resetForm.markAllAsTouched();
      this.errorBanner.set(
        'Enter a new password (8+ chars with letters and numbers) and confirm it.',
      );
      this.triggerShake();
      return;
    }
    const { recoveryCode, newPassword, confirmPassword } = this.resetForm.getRawValue();
    if (newPassword !== confirmPassword) {
      this.errorBanner.set('New password and confirmation must match.');
      this.triggerShake();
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
        next: () => {
          this.recoveryCodeVerified.set(false);
          this.step.set('reset-success');
        },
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
      this.mfaRemainingSeconds.set(0);
      this.recoveryCodeVerified.set(false);
    }
    if (nextStep === 'forgot' || nextStep === 'reset-password') {
      this.recoveryCodeVerified.set(false);
    }
    this.step.set(nextStep);
  }

  private applyMfaChallenge(challenge: AdminMfaChallenge): void {
    this.challenge.set(challenge);
    const expired = this.isChallengeTimestampExpired(challenge.expiresAtUtc);
    this.challengeExpired.set(expired);
    const resendWait = this.secondsUntilUtc(challenge.resendAvailableAtUtc);
    const ttlWait = expired ? 0 : this.secondsUntilUtc(challenge.expiresAtUtc);
    this.resendCooldownSeconds.set(resendWait);
    this.mfaRemainingSeconds.set(ttlWait);
    this.mfaTotalSeconds.set(Math.max(ttlWait, 1));
    this.ensureCooldownTimer();
  }

  private handleAuthProblem(err: unknown, fallback: string): void {
    this.triggerShake();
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

  private triggerShake(): void {
    this.shakeTrigger.update((n) => n + 1);
    if (this.shakeTimerId !== null) {
      clearTimeout(this.shakeTimerId);
    }
    this.shakeTimerId = setTimeout(() => {
      this.shakeTrigger.set(0);
      this.shakeTimerId = null;
    }, 450);
  }

  private formatCountdown(totalSeconds: number): string {
    const mins = Math.floor(totalSeconds / 60);
    const secs = totalSeconds % 60;
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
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
    if (
      this.resendCooldownSeconds() === 0 &&
      this.retryCooldownSeconds() === 0 &&
      this.mfaRemainingSeconds() === 0
    ) {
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
      if (this.mfaRemainingSeconds() > 0) {
        this.mfaRemainingSeconds.update((s) => {
          const next = Math.max(0, s - 1);
          if (next === 0 && this.step() === 'mfa') {
            this.challengeExpired.set(true);
          }
          return next;
        });
      }
      if (
        this.resendCooldownSeconds() === 0 &&
        this.retryCooldownSeconds() === 0 &&
        this.mfaRemainingSeconds() === 0
      ) {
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
