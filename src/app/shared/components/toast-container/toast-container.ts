import { Component, inject } from '@angular/core';
import { ToastService } from '../../../core/services/toast.service';
import { BzIconComponent } from '../bz-icon/bz-icon';

@Component({
  selector: 'app-toast-container',
  standalone: true,
  imports: [BzIconComponent],
  templateUrl: './toast-container.html',
  styleUrl: './toast-container.scss',
})
export class ToastContainerComponent {
  readonly toastService = inject(ToastService);
}
