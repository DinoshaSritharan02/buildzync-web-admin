import { Component, HostListener, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { BzIconComponent } from '../bz-icon/bz-icon';

@Component({
  selector: 'app-confirm-modal',
  standalone: true,
  imports: [FormsModule, BzIconComponent],
  templateUrl: './confirm-modal.html',
  styleUrl: './confirm-modal.scss',
})
export class ConfirmModalComponent {
  readonly title = input.required<string>();
  readonly message = input.required<string>();
  readonly confirmLabel = input<string>('Confirm');
  readonly cancelLabel = input<string>('Cancel');
  readonly tone = input<'warning' | 'danger' | 'info' | 'success'>('warning');
  readonly bannerText = input<string>('');
  readonly requireReason = input<boolean>(false);
  readonly reasonLabel = input<string>('Mandatory Audit Reason');
  readonly reasonPlaceholder = input<string>('Enter concise explanation for audit log...');
  readonly minReasonLength = input<number>(5);

  readonly confirm = output<string>();
  readonly cancel = output<void>();

  readonly reasonValue = signal<string>('');
  readonly errorMsg = signal<string>('');

  @HostListener('document:keydown.escape')
  onEscapeKey(): void {
    this.cancel.emit();
  }

  handleConfirm(): void {
    const trimmed = this.reasonValue().trim();
    if (this.requireReason() && trimmed.length < this.minReasonLength()) {
      this.errorMsg.set(
        `Enter at least ${this.minReasonLength()} characters for the mandatory audit reason.`,
      );
      return;
    }
    this.errorMsg.set('');
    this.confirm.emit(trimmed);
  }
}
