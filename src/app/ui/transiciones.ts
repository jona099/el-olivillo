import { inject } from '@angular/core';
import type { ActivatedRouteSnapshot, CanDeactivateFn, ViewTransitionInfo } from '@angular/router';
import { Sesion } from '../core/sesion';
import { Interfaz } from './interfaz';

function ruta(s: ActivatedRouteSnapshot): string {
  const tramos = s.url.map((u) => u.path);
  return s.children.reduce((r, h) => [r, ruta(h)].filter(Boolean).join('/'), tramos.join('/'));
}

/** Las secciones de la barra están en el primer plano; lo demás se abre encima. */
export function profundidad(camino: string): number {
  if (['', 'tareas', 'plano', 'tiempo', 'mas', 'entrar'].includes(camino)) return 0;
  if (/^(zonas|cuenta|ayuda)/.test(camino)) return 1;
  // Dentro de Más: la pantalla, lo que se abre desde ella y los formularios.
  if (/^(ficha|cuaderno\/)/.test(camino)) return 3;
  return /^(agua|luz|cuentas|cosecha|lluvia|inventario|maquinas|cuaderno|poda|comparar|exportar)$/.test(
    camino,
  )
    ? 1
    : 2;
}

/** Pantallas para rellenar: abajo va el botón de guardar en vez de la barra de secciones. */
export const esFormulario = (url: string) =>
  /^\/(labores\/|tareas\/|cuaderno\/|ficha\/|ajustes|zonas\/nueva|tiempo\/avisos)/.test(url);

/** Elige hacia dónde se mueve la pantalla: la animación está en styles.scss. */
export function alCambiarPantalla({ transition, from, to }: ViewTransitionInfo): void {
  const [antes, despues] = [ruta(from), ruta(to)];
  if (antes === despues) {
    transition.skipTransition();
    return;
  }
  const salto = profundidad(despues) - profundidad(antes);
  const sentido = salto > 0 ? 'entra' : salto < 0 ? 'sale' : 'cambia';
  const raiz = document.documentElement;
  raiz.dataset['transicion'] = sentido;
  // Antes de que el navegador fotografíe la pantalla nueva.
  if (sentido !== 'sale')
    void transition.updateCallbackDone.then(
      () => scrollTo(0, 0),
      () => undefined,
    );
  const limpiar = () => delete raiz.dataset['transicion'];
  void transition.finished.then(limpiar, limpiar);
}

export interface ConCambios {
  cambiosSinGuardar(): boolean;
}

export const avisarSiHayCambios: CanDeactivateFn<ConCambios> = (pantalla) =>
  !inject(Sesion).usuario() ||
  !pantalla.cambiosSinGuardar() ||
  inject(Interfaz).confirmar({
    titulo: '¿Salir sin guardar?',
    texto: 'Se perderá lo que has escrito en esta pantalla.',
    aceptar: 'Salir',
    cancelar: 'Seguir aquí',
    peligro: true,
  });
