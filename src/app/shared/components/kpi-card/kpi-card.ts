import { Component, computed, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { BzIconComponent } from '../bz-icon/bz-icon';

@Component({
  selector: 'app-kpi-card',
  standalone: true,
  imports: [RouterLink, BzIconComponent],
  templateUrl: './kpi-card.html',
  styleUrl: './kpi-card.scss',
})
export class KpiCardComponent {
  readonly label = input.required<string>();
  readonly value = input.required<number | string>();
  readonly subtitle = input<string>('');
  readonly icon = input<string>('dashboard');
  readonly tone = input<'blue' | 'orange' | 'emerald' | 'red' | 'purple'>('blue');
  readonly growthText = input<string>('');
  readonly routeLink = input<string | null>(null);
  readonly loading = input<boolean>(false);

  readonly isNegativeGrowth = computed(() => this.growthText().trim().startsWith('-'));
}
