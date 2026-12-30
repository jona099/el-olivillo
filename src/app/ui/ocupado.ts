import { Directive, input } from '@angular/core';

/** Cambia el texto del botón por una rueda mientras trabaja. El aspecto está en styles.scss. */
@Directive({
  selector: 'button[appOcupado]',
  host: { '[class.ocupado]': 'appOcupado()', '[attr.aria-busy]': 'appOcupado() || null' },
})
export class Ocupado {
  readonly appOcupado = input.required<boolean>();
}
