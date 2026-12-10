import { Injectable, signal } from '@angular/core';

export type ToastTone = 'success' | 'warning' | 'danger' | 'info';

export interface AdminToast {
  readonly id: string;
  readonly title: string;
  readonly message: string;
  readonly tone: ToastTone;
}

@Injectable({ providedIn: 'root' })
export class ToastService {
  private readonly toastsSignal = signal<readonly AdminToast[]>([]);
  readonly toasts = this.toastsSignal.asReadonly();

  show(title: string, message: string, tone: ToastTone = 'info'): string {
    const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    this.toastsSignal.update((list) => [...list, { id, title, message, tone }]);
    return id;
  }

  dismiss(id: string): void {
    this.toastsSignal.update((list) => list.filter((item) => item.id !== id));
  }

  clearAll(): void {
    this.toastsSignal.set([]);
  }
}
