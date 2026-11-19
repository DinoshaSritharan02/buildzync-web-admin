import { Component, input, output } from '@angular/core';
import { BzIconComponent } from '../bz-icon/bz-icon';

@Component({
  selector: 'app-empty-state',
  standalone: true,
  imports: [BzIconComponent],
  templateUrl: './empty-state.html',
  styleUrl: './empty-state.scss',
})
export class EmptyStateComponent {
  readonly title = input.required<string>();
  readonly message = input.required<string>();
  readonly icon = input<string>('info');
  readonly actionLabel = input<string>('');

  readonly action = output<void>();
}
