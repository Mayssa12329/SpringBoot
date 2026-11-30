import { Component, computed, inject } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop';
import { map } from 'rxjs';
import { IconComponent } from '../shared/icon.component';

@Component({
  selector: 'app-placeholder',
  imports: [IconComponent],
  template: `
    <div class="box">
      <app-icon name="paw" [size]="44" />
      <h2>{{ title() }}</h2>
      <p>This module is coming soon.</p>
    </div>`,
  styles: [`.box{display:grid;justify-items:center;gap:6px;padding:80px 20px;color:var(--green-700);text-align:center}
    h2{margin:8px 0 0;color:var(--ink)} p{margin:0;color:var(--muted)}`]
})
export class PlaceholderComponent {
  private readonly section = toSignal(inject(ActivatedRoute).paramMap.pipe(map(p => p.get('section') ?? '')), { initialValue: '' });
  protected readonly title = computed(() => this.section().replace(/(^|-)(\w)/g, (_, __, c: string) => c.toUpperCase()));
}
