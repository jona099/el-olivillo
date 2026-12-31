import { Component, type ElementRef, effect, inject, viewChild } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { Actualizacion } from '../core/actualizacion';

/** «Hay una versión nueva»: se elige entre recargar ya o seguir un rato con la de ahora. */
@Component({
  selector: 'app-ventana-version',
  imports: [MatButtonModule, MatIconModule],
  template: `
    <dialog
      #ventana
      class="ventana"
      aria-labelledby="version-titulo"
      aria-describedby="version-texto"
      (close)="!ventana.open && actualizacion.ventana() && actualizacion.aplazar()"
    >
      @if (actualizacion.nueva(); as nueva) {
        <div class="paisaje" aria-hidden="true">
          <span class="sol"></span>
          <img src="ilustraciones/olivar.svg" alt="" />
        </div>
        <h2 id="version-titulo">
          {{ actualizacion.rota() ? 'Hay que recargar la aplicación' : 'Hay una versión nueva' }}
        </h2>
        <p id="version-texto">
          @if (actualizacion.rota()) {
            Al móvil le falta parte de la aplicación. Se arregla recargando, con cobertura.
          } @else {
            Se ha detectado una nueva versión de El Olivillo. Recarga para usarla: tarda un momento
            y no se pierde nada de lo guardado.
          }
        </p>
        @if (nueva.novedades?.length) {
          <ul aria-label="Novedades">
            @for (n of nueva.novedades; track n) {
              <li><mat-icon svgIcon="hecha" aria-hidden="true" />{{ n }}</li>
            }
          </ul>
        }
        <div class="botones">
          <button mat-button type="button" (click)="actualizacion.aplazar()">Ahora no</button>
          <button mat-flat-button type="button" (click)="actualizacion.recargar()">
            <mat-icon svgIcon="recargar" aria-hidden="true" />
            Recargar
          </button>
        </div>
      }
    </dialog>
  `,
  styles: `
    .paisaje {
      position: relative;
      height: 132px;
      margin: -28px -20px 22px;
      background: linear-gradient(#f1d9ad, #f7ead0);
      overflow: hidden;
    }
    .paisaje img {
      position: absolute;
      inset: auto 0 0;
      width: 100%;
      height: 86px;
      object-fit: cover;
      object-position: 30% 100%;
    }
    .sol {
      position: absolute;
      right: 24%;
      top: 26px;
      width: 44px;
      height: 44px;
      border-radius: 50%;
      background: var(--color-ocre);
      animation: amanece 900ms 120ms var(--curva) backwards;
    }
    ul {
      display: grid;
      gap: 10px;
      margin: 18px 0 0;
      padding: 14px 16px;
      border-radius: 16px;
      background: var(--color-campo);
      font-size: 14.5px;
      line-height: 1.4;
      list-style: none;
      text-align: left;
    }
    li {
      display: flex;
      gap: 10px;
    }
    li mat-icon {
      flex: none;
      width: 20px;
      height: 20px;
      color: var(--color-primario);
    }
    @keyframes amanece {
      from {
        transform: translateY(70px);
      }
    }
  `,
  styleUrl: './ventana.scss',
})
export class VentanaVersion {
  protected readonly actualizacion = inject(Actualizacion);
  private readonly ventana = viewChild.required<ElementRef<HTMLDialogElement>>('ventana');

  constructor() {
    effect(() => {
      const d = this.ventana().nativeElement;
      if (this.actualizacion.ventana()) {
        if (!d.open) d.showModal();
      } else if (d.open) d.close();
    });
  }
}
