import { Component, effect, inject, input, signal } from '@angular/core';
import type { Foto } from '../core/bd-local';
import { Remoto } from '../core/remoto';
import { Sesion } from '../core/sesion';
import { rutaFoto } from '../core/sincronizar';

/** Muestra una foto del móvil o, si se hizo en otro, la descarga y la guarda para verla sin red. */
@Component({
  selector: 'app-foto',
  template: `
    @if (url()) {
      <img [src]="url()" alt="Foto de la labor" />
    } @else if (fallo()) {
      <span>Se verá con cobertura</span>
    } @else {
      <span class="solo-lector">Cargando…</span>
      <span class="hueso"></span>
    }
  `,
  styles: `
    :host {
      display: grid;
      place-items: center;
      aspect-ratio: 1;
      border-radius: 16px;
      overflow: hidden;
      background: var(--color-relleno);
      font: var(--mat-sys-body-small);
      text-align: center;
    }
    img {
      width: 100%;
      height: 100%;
      object-fit: cover;
      animation: aparece 260ms ease-out;
    }
    .hueso {
      width: 100%;
      height: 100%;
      border-radius: 0;
    }
    @keyframes aparece {
      from {
        opacity: 0;
      }
    }
  `,
})
export class FotoLabor {
  readonly foto = input.required<Foto>();
  private readonly remoto = inject(Remoto);
  private readonly sesion = inject(Sesion);
  protected readonly url = signal<string | null>(null);
  protected readonly fallo = signal(false);

  constructor() {
    effect((alLimpiar) => {
      const foto = this.foto();
      const bd = this.sesion.bd();
      let url: string | null = null;
      let vigente = true;
      alLimpiar(() => {
        vigente = false;
        if (url) URL.revokeObjectURL(url);
      });
      void (async () => {
        try {
          let blob = (await bd?.archivos.get(foto.id))?.blob;
          if (!blob) {
            blob = await this.remoto.bajarArchivo(rutaFoto(foto));
            await bd?.archivos.put({ id: foto.id, blob });
          }
          if (!vigente) return;
          url = URL.createObjectURL(blob);
          this.url.set(url);
        } catch {
          if (vigente) this.fallo.set(true);
        }
      })();
    });
  }
}
