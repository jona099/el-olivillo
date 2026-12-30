import { Component, computed, inject, linkedSignal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { RouterLink } from '@angular/router';
import { dentro, rangoCampana } from '../calculos/campana';
import { enPlazo, finPlazo } from '../calculos/cuaderno';
import { AjustesFinca } from '../core/ajustes';
import { enVivo } from '../core/en-vivo';
import { fechaCorta, hoy } from '../core/fechas';
import { euros, numero } from '../core/formato';
import { ParcelaActiva } from '../core/parcela';
import { Cabecera } from '../ui/cabecera';
import { Campanas } from '../ui/campanas';
import { Esqueleto } from '../ui/esqueleto';
import { type Fila, ListaFilas } from '../ui/filas';
import { type Parte, Reparto } from '../ui/reparto';
import { Vacio } from '../ui/vacio';

@Component({
  selector: 'app-cosecha',
  imports: [
    RouterLink,
    MatButtonModule,
    MatIconModule,
    Cabecera,
    Campanas,
    Esqueleto,
    ListaFilas,
    Reparto,
    Vacio,
  ],
  template: `
    <app-cabecera titulo="Cosecha" />
    <app-campanas [(ano)]="ano" />
    @for (p of plazos(); track p.id) {
      <p class="tarjeta plazo entra" role="status">{{ p.texto }}</p>
    }
    @if (!lista()) {
      <app-esqueleto [filas]="5" />
    } @else if (lista()!.length) {
      <section class="resumen entra">
        <div class="cifras">
          <p>
            <span>Recogidos</span><strong>{{ numero(kilos(), 0) }} kg</strong>
          </p>
          @if (rendimiento(); as r) {
            <p>
              <span>Rendimiento</span><strong>{{ numero(r, 1) }} %</strong>
            </p>
          }
          <p>
            <span>Cobrado</span><strong>{{ euros(cobrado()) }}</strong>
          </p>
        </div>
      </section>
      <section class="tarjeta entra" style="--i: 1">
        <h2>Por producto</h2>
        <app-reparto [partes]="productos()" />
      </section>
      <section class="tarjeta entra" style="--i: 2">
        <h2>Por zona</h2>
        <app-reparto [partes]="porZona()" />
      </section>
      <app-filas [filas]="filas()" />
    } @else {
      <app-vacio
        class="entra"
        icono="cosecha"
        titulo="No hay cosecha apuntada en esta campaña."
        texto="Apunta los kilos de cada zona para comparar unos años con otros."
      />
    }
    @if (parcela.puedeEditar()) {
      <a mat-fab extended class="anadir" routerLink="/ficha/cosecha">
        <mat-icon svgIcon="anadir" aria-hidden="true" />
        Apuntar cosecha
      </a>
    }
  `,
  styles: `
    :host {
      display: block;
      padding-bottom: 56px;
    }
    .plazo {
      margin-top: 0;
      color: var(--color-acento);
      font-weight: 600;
    }
  `,
})
export class Cosechas {
  protected readonly parcela = inject(ParcelaActiva);
  private readonly ajustes = inject(AjustesFinca);
  protected readonly euros = euros;
  protected readonly numero = numero;
  protected readonly ano = linkedSignal(() => this.ajustes.campanaActual());

  private readonly zonas = enVivo((bd) => bd.zonas.toArray(), []);
  private readonly tratamientos = enVivo((bd) => bd.tratamientos.toArray(), []);
  private readonly todas = enVivo((bd) => bd.cosechas.orderBy('fecha').toArray(), undefined);

  protected readonly plazos = computed(() =>
    enPlazo(this.tratamientos(), hoy()).map((t) => ({
      id: t.id,
      texto: `${this.zona(t.zona_id)?.nombre ?? 'Toda la finca'}: no recojas ${t.cultivo.toLowerCase()} hasta el ${fechaCorta(finPlazo(t)!)}, por el tratamiento con ${t.producto}.`,
    })),
  );
  protected readonly lista = computed(() => {
    const rango = rangoCampana(this.ano(), this.ajustes.valor().campana_mes);
    return this.todas()
      ?.filter((c) => !c.borrado_en && dentro(c.fecha, rango))
      .reverse();
  });
  protected readonly kilos = computed(() => suma(this.lista(), (c) => c.kilos));
  protected readonly cobrado = computed(() => suma(this.lista(), (c) => c.importe ?? 0));
  /** Cada entrega pesa según sus kilos. */
  protected readonly rendimiento = computed(() => {
    const con = this.lista()?.filter((c) => c.rendimiento != null);
    return con?.length
      ? suma(con, (c) => c.kilos * c.rendimiento!) / suma(con, (c) => c.kilos)
      : null;
  });

  private zona(id: string | null) {
    return this.zonas().find((z) => z.id === id);
  }

  private agrupar(clave: (c: { producto: string; zona_id: string | null }) => string) {
    const r = new Map<string, number>();
    for (const c of this.lista() ?? []) r.set(clave(c), (r.get(clave(c)) ?? 0) + c.kilos);
    return [...r].sort((a, b) => b[1] - a[1]);
  }

  protected readonly productos = computed<Parte[]>(() =>
    this.agrupar((c) => c.producto).map(([nombre, valor]) => ({
      nombre,
      valor,
      texto: `${numero(valor, 0)} kg`,
    })),
  );
  protected readonly porZona = computed<Parte[]>(() =>
    this.agrupar((c) => c.zona_id ?? '').map(([id, valor]) => {
      const z = this.zona(id);
      const arbol = z?.arboles ? ` · ${numero(valor / z.arboles, 1)} kg/árbol` : '';
      const ha = z ? ` · ${numero(valor / (z.superficie_m2 / 10_000), 0)} kg/ha` : '';
      return {
        nombre: z?.nombre ?? 'Toda la finca',
        valor,
        texto: `${numero(valor, 0)} kg${arbol || ha}`,
      };
    }),
  );
  protected readonly filas = computed<Fila[]>(() =>
    (this.lista() ?? []).map((c) => ({
      id: c.id,
      enlace: ['/ficha', 'cosecha', c.id],
      icono: 'cosecha',
      titulo: c.producto,
      linea: [fechaCorta(c.fecha), this.zona(c.zona_id)?.nombre, c.destino]
        .filter(Boolean)
        .join(' · '),
      dato: `${numero(c.kilos, 1)} kg`,
    })),
  );
}

const suma = <T>(lista: T[] | undefined, de: (x: T) => number) =>
  (lista ?? []).reduce((s, x) => s + de(x), 0);
