import { Component, type ElementRef, effect, inject, linkedSignal, viewChild } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { Interfaz, type Mensaje, type Pregunta } from './interfaz';
import { VentanaVersion } from './ventana-version';

/** Mensajes, preguntas y esperas que se ven por encima de cualquier pantalla. */
@Component({
  selector: 'app-capas',
  imports: [MatButtonModule, MatIconModule, VentanaVersion],
  template: `
    <div class="mensajes" role="status" aria-live="polite">
      @for (m of ui.mensaje() ? [ui.mensaje()!] : []; track m.id) {
        <div class="mensaje" [class]="m.tono" animate.leave="se-va">
          <mat-icon [svgIcon]="m.tono" aria-hidden="true" />
          <span>{{ m.texto }}</span>
          @if (m.accion; as a) {
            <button type="button" (click)="pulsar(m)">{{ a.texto }}</button>
          } @else {
            <button type="button" class="cerrar" aria-label="Cerrar" (click)="ui.cerrarMensaje()">
              <mat-icon svgIcon="quitar" />
            </button>
          }
        </div>
      }
    </div>

    <dialog
      #dialogo
      class="ventana"
      aria-labelledby="pregunta-titulo"
      aria-describedby="pregunta-texto"
      (close)="!dialogo.open && ui.contestar(false)"
    >
      @if (ultima(); as p) {
        <span class="sello" [class.tinta-tierra]="p.peligro">
          <mat-icon [svgIcon]="p.peligro ? 'error' : 'info'" aria-hidden="true" />
        </span>
        <h2 id="pregunta-titulo">{{ p.titulo }}</h2>
        <p id="pregunta-texto">{{ p.texto }}</p>
        <div class="botones">
          <button mat-stroked-button type="button" (click)="ui.contestar(false)">
            {{ p.cancelar ?? 'Cancelar' }}
          </button>
          <button
            mat-flat-button
            type="button"
            [class.peligro]="p.peligro"
            (click)="ui.contestar(true)"
          >
            {{ p.aceptar }}
          </button>
        </div>
      }
    </dialog>

    @if (ui.espera(); as texto) {
      <div class="espera" role="alert" animate.leave="se-va">
        <div class="centro">
          <img src="icons/logo-simple.svg" width="72" height="72" alt="" />
          <span class="barra"></span>
          <p>{{ texto }}</p>
        </div>
      </div>
    }

    <app-ventana-version />
  `,
  styleUrls: ['./ventana.scss', './capas.scss'],
})
export class Capas {
  protected readonly ui = inject(Interfaz);
  /** Se conserva mientras el diálogo termina de cerrarse. */
  protected readonly ultima = linkedSignal<Pregunta | null, Pregunta | null>({
    source: this.ui.pregunta,
    computation: (p, antes) => p ?? antes?.value ?? null,
  });
  private readonly dialogo = viewChild.required<ElementRef<HTMLDialogElement>>('dialogo');

  constructor() {
    effect(() => {
      const d = this.dialogo().nativeElement;
      if (this.ui.pregunta()) {
        if (!d.open) d.showModal();
      } else if (d.open) d.close();
    });
  }

  protected pulsar(m: Mensaje): void {
    this.ui.cerrarMensaje();
    m.accion?.hacer();
  }
}
