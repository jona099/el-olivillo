import { Component, computed, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { RouterLink } from '@angular/router';
import { enVivo } from '../core/en-vivo';
import { AvisosMovil } from '../tiempo/avisos-movil';
import { Cabecera } from '../ui/cabecera';
import { Campo } from '../ui/campo';
import { Interfaz } from '../ui/interfaz';
import { Sello } from '../ui/sello';
import { Vacio } from '../ui/vacio';
import { Pistas } from './pistas';
import { buscarTemas } from './temas';

@Component({
  selector: 'app-ayuda',
  imports: [RouterLink, MatButtonModule, MatIconModule, Cabecera, Campo, Sello, Vacio],
  template: `
    <app-cabecera titulo="Ayuda" />

    @if (pasos(); as lista) {
      @if (hechos() < lista.length) {
        <section class="resumen entra" aria-labelledby="primeros">
          <h2 id="primeros">Primeros pasos</h2>
          <p>Llevas {{ hechos() }} de {{ lista.length }}. Toca uno para hacerlo.</p>
          <div class="progreso" aria-hidden="true">
            <span [style.width.%]="(100 * hechos()) / lista.length"></span>
          </div>
          <ul>
            @for (p of lista; track p.texto) {
              <li>
                <a [routerLink]="p.ruta" [class.hecho]="p.hecho">
                  <mat-icon [svgIcon]="p.hecho ? 'hecha' : 'por-hacer'" aria-hidden="true" />
                  <span>
                    {{ p.texto }}
                    @if (p.hecho) {
                      <span class="solo-lector">(hecho)</span>
                    }
                  </span>
                  <mat-icon class="seguir" svgIcon="seguir" aria-hidden="true" />
                </a>
              </li>
            }
          </ul>
        </section>
      }
    }

    <app-campo class="buscador" etiqueta="¿Qué quieres hacer?" icono="buscar">
      <input
        #b
        type="search"
        enterkeyhint="search"
        placeholder="Por ejemplo, riego o contraseña"
        (input)="busca.set(b.value)"
      />
    </app-campo>

    @for (g of grupos(); track g.nombre) {
      <h2>{{ g.nombre }}</h2>
      <div class="lista">
        @for (t of g.temas; track t.id) {
          <details name="ayuda">
            <summary class="fila">
              <app-sello [icono]="t.icono" />
              <strong class="textos">{{ t.titulo }}</strong>
              <mat-icon class="seguir" svgIcon="seguir" aria-hidden="true" />
            </summary>
            <div class="cuerpo">
              <ul>
                @for (p of t.pasos; track p) {
                  <li>{{ p }}</li>
                }
              </ul>
              @if (t.ir; as ir) {
                <a mat-stroked-button [routerLink]="ir.ruta">{{ ir.texto }}</a>
              }
            </div>
          </details>
        }
      </div>
    } @empty {
      <app-vacio
        icono="buscar"
        titulo="No hay nada con esas palabras."
        texto="Prueba con una sola, como «pozo» o «foto»."
      />
    }

    <section class="tarjeta consejos">
      <h2>Consejos de cada pantalla</h2>
      <p>Salen la primera vez que abres una pantalla. Si los cerraste, puedes volver a verlos.</p>
      <button mat-stroked-button type="button" (click)="repetir()">Volver a mostrarlos</button>
    </section>
  `,
  styles: `
    .resumen h2 {
      margin: 0 0 4px;
      font-size: 23px;
    }
    .progreso {
      height: 8px;
      margin: 14px 0 6px;
      border-radius: 4px;
      background: rgb(255 255 255 / 22%);
      overflow: hidden;
    }
    .progreso span {
      display: block;
      height: 100%;
      border-radius: 4px;
      background: var(--color-ocre);
    }
    ul {
      margin: 0;
      padding: 0;
      list-style: none;
    }
    .resumen a {
      display: flex;
      align-items: center;
      gap: 12px;
      min-height: 48px;
      color: inherit;
      font-weight: 600;
      text-decoration: none;
    }
    .resumen a > span {
      flex: 1;
    }
    .resumen a mat-icon {
      flex: none;
    }
    .resumen .hecho {
      font-weight: 400;
    }
    .resumen .hecho mat-icon:first-child {
      color: var(--color-ocre);
    }
    .buscador {
      margin-top: 20px;
    }
    .buscador ::ng-deep .caja {
      background: var(--color-superficie);
    }
    details + details {
      border-top: 1px solid var(--color-borde);
    }
    summary {
      cursor: pointer;
      list-style: none;
    }
    summary::-webkit-details-marker {
      display: none;
    }
    summary .seguir {
      transition: rotate 240ms var(--curva);
    }
    [open] summary .seguir {
      rotate: 90deg;
    }
    .cuerpo {
      padding: 0 16px 20px 74px;
    }
    .cuerpo ul {
      display: grid;
      gap: 10px;
    }
    .cuerpo li {
      position: relative;
      padding-left: 20px;
      font-size: 15px;
      text-wrap: pretty;
    }
    .cuerpo li::before {
      content: '';
      position: absolute;
      top: 7px;
      left: 0;
      width: 10px;
      height: 10px;
      border-radius: 0 100% 0 100%;
      background: var(--color-primario);
    }
    .cuerpo a {
      margin-top: 16px;
    }
    .consejos {
      margin-top: 28px;
    }
  `,
})
export class Ayuda {
  private readonly ui = inject(Interfaz);
  private readonly pistas = inject(Pistas);
  private readonly movil = inject(AvisosMovil);

  protected readonly busca = signal('');
  protected readonly grupos = computed(() => buscarTemas(this.busca()));

  private readonly hay = enVivo(async (bd) => {
    const alguna = async (tabla: 'recintos' | 'zonas' | 'labores' | 'tareas' | 'ajustes') =>
      !!(await bd
        .table<{ borrado_en: string | null }>(tabla)
        .filter((x) => !x.borrado_en)
        .first());
    return {
      contorno: await alguna('recintos'),
      zonas: await alguna('zonas'),
      labores: await alguna('labores'),
      tareas: await alguna('tareas'),
      ajustes: await alguna('ajustes'),
    };
  }, undefined);
  protected readonly pasos = computed(() => {
    const h = this.hay();
    return (
      h && [
        { texto: 'Pon el contorno de la finca', ruta: '/plano/contorno', hecho: h.contorno },
        { texto: 'Dibuja las zonas', ruta: '/plano', hecho: h.zonas },
        { texto: 'Apunta la primera labor', ruta: '/labores/nueva', hecho: h.labores },
        { texto: 'Crea una tarea', ruta: '/tareas/nueva', hecho: h.tareas },
        { texto: 'Revisa los datos de la bomba', ruta: '/ajustes', hecho: h.ajustes },
        { texto: 'Activa los avisos', ruta: '/tiempo/avisos', hecho: !!this.movil.activo() },
      ]
    );
  });
  protected readonly hechos = computed(() => this.pasos()?.filter((p) => p.hecho).length ?? 0);

  protected repetir(): void {
    this.pistas.olvidar();
    this.ui.exito('Los consejos volverán a salir');
  }
}
