import { Component, computed, input } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { tintaDe } from '../core/iconos';

/** Dibujo dentro de un círculo, con la tinta de su asunto. El aspecto está en styles.scss. */
@Component({
  selector: 'app-sello',
  imports: [MatIconModule],
  host: { '[class]': 'clases()', 'aria-hidden': 'true' },
  template: `<mat-icon [svgIcon]="icono()" />`,
})
export class Sello {
  readonly icono = input.required<string>();
  protected readonly clases = computed(() => `sello ${tintaDe(this.icono())}`);
}
