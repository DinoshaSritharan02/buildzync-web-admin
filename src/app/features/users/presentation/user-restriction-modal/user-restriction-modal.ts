import {
  Component,
  ElementRef,
  HostListener,
  computed,
  effect,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { BzIconComponent } from '../../../../shared/components/bz-icon/bz-icon';
import { StatusBadgeComponent } from '../../../../shared/components/status-badge/status-badge';
import { UserRestrictionModalMode } from '../../application/users.store';
import {
  AdminDirectoryUser,
  AdminReactivateUserRequest,
  AdminSuspendUserRequest,
  validateReactivateRequest,
  validateSuspendRequest,
} from '../../domain/users.models';

@Component({
  selector: 'app-user-restriction-modal',
  standalone: true,
  imports: [FormsModule, BzIconComponent, StatusBadgeComponent],
  templateUrl: './user-restriction-modal.html',
  styleUrl: './user-restriction-modal.scss',
})
export class UserRestrictionModalComponent {
  readonly user = input.required<AdminDirectoryUser>();
  readonly mode = input.required<UserRestrictionModalMode>();
  readonly actorAdminId = input<string | null>(null);
  readonly submitting = input<boolean>(false);
  readonly errorMsg = input<string>('');

  readonly confirmSuspend = output<AdminSuspendUserRequest>();
  readonly confirmReactivate = output<AdminReactivateUserRequest>();
  readonly cancelModal = output<void>();

  readonly policyField = viewChild<ElementRef<HTMLInputElement>>('policyField');
  readonly reasonField = viewChild<ElementRef<HTMLTextAreaElement>>('reasonField');

  readonly policyRef = signal('SEC-2026-001');
  readonly reason = signal('');
  readonly validationError = signal('');

  readonly combinedError = computed(() => this.validationError() || this.errorMsg());

  readonly isSelfTarget = computed(() => {
    const actor = this.actorAdminId();
    return Boolean(actor && actor === this.user().userId);
  });

  constructor() {
    effect(() => {
      const currentMode = this.mode();
      this.validationError.set('');
      this.reason.set('');
      queueMicrotask(() => {
        if (currentMode === 'suspend') {
          this.policyField()?.nativeElement.focus();
        } else {
          this.reasonField()?.nativeElement.focus();
        }
      });
    });
  }

  @HostListener('document:keydown.escape')
  onEscapeKey(): void {
    if (!this.submitting()) {
      this.cancelModal.emit();
    }
  }

  handleCancel(): void {
    if (!this.submitting()) {
      this.cancelModal.emit();
    }
  }

  handleSubmit(): void {
    if (this.submitting()) {
      return;
    }

    const target = this.user();
    if (this.mode() === 'suspend') {
      const err = validateSuspendRequest(
        target,
        this.actorAdminId(),
        this.policyRef(),
        this.reason(),
      );
      if (err) {
        this.validationError.set(err);
        return;
      }
      this.validationError.set('');
      this.confirmSuspend.emit({
        targetUserId: target.userId,
        actorAdminId: this.actorAdminId() ?? '',
        policyRef: this.policyRef().trim(),
        reason: this.reason().trim(),
        expectedRowVersion: target.rowVersion,
      });
      return;
    }

    const err = validateReactivateRequest(target, this.reason());
    if (err) {
      this.validationError.set(err);
      return;
    }
    this.validationError.set('');
    this.confirmReactivate.emit({
      targetUserId: target.userId,
      reason: this.reason().trim(),
      expectedRowVersion: target.rowVersion,
    });
  }
}
