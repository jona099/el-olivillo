import { type Signal, computed } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { type FormGroup, type NgControl, type ValidationErrors, Validators } from '@angular/forms';
import { map, of, startWith, switchMap } from 'rxjs';
import { hoy, sumar } from '../core/fechas';
import { numero } from '../core/formato';
import type { Interfaz } from './interfaz';

export interface Atajo {
  texto: string;
  valor: string;
}

/** Fechas que más se usan al apuntar algo ya hecho. */
export const atajosPasado = (): Atajo[] => [
  { texto: 'Hoy', valor: hoy() },
  { texto: 'Ayer', valor: sumar(hoy(), -1, 'dias') },
];
/** Y al programar algo por hacer. */
export const atajosFuturo = (): Atajo[] => [
  { texto: 'Hoy', valor: hoy() },
  { texto: 'Mañana', valor: sumar(hoy(), 1, 'dias') },
  { texto: 'En una semana', valor: sumar(hoy(), 7, 'dias') },
];

export function textoFallo(e: ValidationErrors): string {
  if (e['required']) return 'Falta este dato.';
  if (e['min']) return `Tiene que ser ${numero(e['min'].min, 4)} o más.`;
  if (e['max']) return `Como mucho, ${numero(e['max'].max, 4)}.`;
  if (e['minlength']) return `Hacen falta ${e['minlength'].requiredLength} letras o más.`;
  if (e['maxlength']) return `Como mucho, ${e['maxlength'].requiredLength} letras.`;
  if (e['email']) return 'Escribe un email completo, como nombre@correo.es.';
  if (e['pattern']) return 'Escribe un número sin decimales.';
  return 'Revisa este dato.';
}

/** Lo que hay que enseñar de un control: su valor, si es obligatorio y en qué falla. */
export function estadoDe(control: Signal<NgControl | null | undefined>) {
  const visto = toSignal(
    toObservable(control).pipe(
      // Dentro de un @if o un @switch, el control se conecta un instante después de aparecer.
      switchMap((c) => (c && !c.control ? Promise.resolve(c) : of(c))),
      switchMap((c) => {
        const k = c?.control;
        if (!k) return of(null);
        return k.events.pipe(
          startWith(null),
          map(() => ({
            valor: k.value as unknown,
            requerido: k.hasValidator(Validators.required),
            apagado: k.disabled,
            fallo: k.touched && k.errors ? textoFallo(k.errors) : null,
          })),
        );
      }),
    ),
    { initialValue: null },
  );
  return {
    valor: computed(() => visto()?.valor),
    requerido: computed(() => !!visto()?.requerido),
    apagado: computed(() => !!visto()?.apagado),
    fallo: computed(() => visto()?.fallo ?? null),
  };
}

/** Antes de guardar: marca lo que falta y lleva hasta el primer fallo. */
export function todoBien(grupo: FormGroup, ui: Interfaz): boolean {
  grupo.markAllAsTouched();
  if (grupo.valid) return true;
  ui.error('Falta algún dato. Está marcado en el formulario.');
  // Los avisos se pintan después de esta llamada.
  setTimeout(() => {
    const campo = document.querySelector('.con-fallo');
    campo?.scrollIntoView({ block: 'center' });
    campo?.querySelector<HTMLElement>('input, select, textarea, button')?.focus({
      preventScroll: true,
    });
  });
  return false;
}
