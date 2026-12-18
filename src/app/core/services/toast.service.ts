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
  static readonly DEFAULT_DURATION_MS = 3500;

  private readonly toastsSignal = signal<readonly AdminToast[]>([]);
  private readonly timers = new Map<string, ReturnType<typeof setTimeout>>();
  readonly toasts = this.toastsSignal.asReadonly();

  show(
    title: string,
    message: string,
    tone: ToastTone = 'info',
    durationMs: number = ToastService.DEFAULT_DURATION_MS,
  ): string {
    const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    this.toastsSignal.update((list) => [...list, { id, title, message, tone }]);

    if (durationMs > 0) {
      const timer = setTimeout(() => {
        this.timers.delete(id);
        this.dismiss(id);
      }, durationMs);
      this.timers.set(id, timer);
    }

    return id;
  }

  dismiss(id: string): void {
    const timer = this.timers.get(id);
    if (timer !== undefined) {
      clearTimeout(timer);
      this.timers.delete(id);
    }
    this.toastsSignal.update((list) => list.filter((item) => item.id !== id));
  }

  clearAll(): void {
    for (const timer of this.timers.values()) {
      clearTimeout(timer);
    }
    this.timers.clear();
    this.toastsSignal.set([]);
  }
}
