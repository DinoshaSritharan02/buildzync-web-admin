import { Component, OnInit, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { finalize } from 'rxjs';
import { AdminAuthStep, AdminMfaChallenge } from '../../core/models/admin-auth.model';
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
  private readonly authGateway = inject(ADMIN_AUTH_GATEWAY);
  private readonly sessionService = inject(AdminSessionService);
  private readonly toastService = inject(ToastService);

  readonly step = signal<AdminAuthStep>('credentials');
  readonly showPassword = signal(false);
  readonly submitting = signal(false);
  readonly errorBanner = signal('');
  readonly infoBanner = signal('');
  readonly challenge = signal<AdminMfaChallenge | null>(null);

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
    newPassword: ['', [Validators.required, Validators.minLength(8)]],
    confirmPassword: ['', [Validators.required, Validators.minLength(8)]],
  });

  ngOnInit(): void {
    const query = this.route.snapshot.queryParamMap;
    if (query.get('reason') === 'session_expired') {
      this.errorBanner.set('Your administrative session expired. Re-authenticate with MFA.');
    } else if (query.get('mfa') === 'required') {
      this.infoBanner.set('Mandatory Platform Admin credentials and 6-digit MFA are required.');
    }
  }

  submitCredentials(): void {
    if (this.credentialsForm.invalid) {
      this.credentialsForm.markAllAsTouched();
      this.errorBanner.set('Enter a valid administrator email and password.');
      return;
    }

    this.errorBanner.set('');
    this.infoBanner.set('');
    this.submitting.set(true);

    const { email, password } = this.credentialsForm.getRawValue();
    this.authGateway
      .signIn({ email, password })
      .pipe(finalize(() => this.submitting.set(false)))
      .subscribe({
        next: (challenge) => {
          this.challenge.set(challenge);
          this.mfaForm.reset({ code: '' });
          this.step.set('mfa');
        },
        error: (err: unknown) => {
          this.errorBanner.set(this.extractMessage(err, 'Unable to verify administrator credentials.'));
        },
      });
  }

  submitMfa(): void {
    const activeChallenge = this.challenge();
    if (!activeChallenge) {
      this.errorBanner.set('Authentication challenge missing or expired. Sign in again.');
      this.step.set('credentials');
      return;
    }

    if (this.mfaForm.invalid) {
      this.mfaForm.markAllAsTouched();
      this.errorBanner.set('Enter the 6-digit verification code from your authenticator app.');
      return;
    }

    this.errorBanner.set('');
    this.submitting.set(true);

    const { code } = this.mfaForm.getRawValue();
    this.authGateway
      .verifyMfa({ challengeId: activeChallenge.challengeId, code })
      .pipe(finalize(() => this.submitting.set(false)))
      .subscribe({
        next: (session) => {
          this.sessionService.setSession(session);
          if (!this.sessionService.hasPrivilegedAccess()) {
            this.errorBanner.set('Server did not grant a verified Platform Admin MFA session.');
            return;
          }
          this.toastService.show('MFA verified', 'Platform Admin session established.', 'success');
          void this.router.navigate(['/admin/dashboard']);
        },
        error: (err: unknown) => {
          this.errorBanner.set(this.extractMessage(err, 'Invalid or expired MFA verification code.'));
        },
      });
  }

  resendMfa(): void {
    const activeChallenge = this.challenge();
    if (!activeChallenge) {
      return;
    }
    this.errorBanner.set('');
    this.submitting.set(true);
    this.authGateway
      .resendMfaChallenge(activeChallenge.challengeId)
      .pipe(finalize(() => this.submitting.set(false)))
      .subscribe({
        next: (updated) => {
          this.challenge.set(updated);
          this.infoBanner.set('A refreshed MFA challenge has been issued.');
        },
        error: (err: unknown) => {
          this.errorBanner.set(this.extractMessage(err, 'Unable to resend MFA challenge.'));
        },
      });
  }

  submitForgot(): void {
    if (this.forgotForm.invalid) {
      this.forgotForm.markAllAsTouched();
      return;
    }
    this.errorBanner.set('');
    this.submitting.set(true);
    this.authGateway
      .startRecovery(this.forgotForm.getRawValue())
      .pipe(finalize(() => this.submitting.set(false)))
      .subscribe({
        next: () => {
          this.step.set('reset-password');
        },
        error: (err: unknown) => {
          this.errorBanner.set(this.extractMessage(err, 'Unable to initiate account recovery.'));
        },
      });
  }

  submitReset(): void {
    if (this.resetForm.invalid) {
      this.resetForm.markAllAsTouched();
      return;
    }
    const { recoveryCode, newPassword, confirmPassword } = this.resetForm.getRawValue();
    if (newPassword !== confirmPassword) {
      this.errorBanner.set('New password and confirmation must match.');
      return;
    }
    this.errorBanner.set('');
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
          this.errorBanner.set(this.extractMessage(err, 'Unable to reset password.'));
        },
      });
  }

  setStep(nextStep: AdminAuthStep): void {
    this.errorBanner.set('');
    this.infoBanner.set('');
    this.step.set(nextStep);
  }

  private extractMessage(err: unknown, fallback: string): string {
    if (err instanceof ApiProblemError) {
      return err.problem.detail || err.problem.title;
    }
    return fallback;
  }
}
