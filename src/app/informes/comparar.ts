import { Component, computed, effect, inject, linkedSignal } from '@angular/core';
import { consumos } from '../calculos/agua';
import { rangoCampana } from '../calculos/campana';
import { type Balance, balance } from '../calculos/comparar';
import { apuntes } from '../calculos/cuentas';
import { AjustesFinca } from '../core/ajustes';
import { enVivo } from '../core/en-vivo';
import { euros, numero } from '../core/formato';
import { LluviaDiaria } from '../cuentas/lluvia-estimada';
import { Cabecera } from '../ui/cabecera';
import { Campanas } from '../ui/campanas';
import { Esqueleto } from '../ui/esqueleto';
import { type Parte, Reparto } from '../ui/reparto';

const CAMPANAS = 3;
const MEDIDAS: { clave: keyof Balance; nombre: string; texto: (n: number) => string }[] = [
  { clave: 'kilos', nombre: 'Cosecha', texto: (n) => `${numero(n, 0)} kg` },
  { clave: 'kgArbol', nombre: 'Kilos por árbol', texto: (n) => `${numero(n, 1)} kg` },
  { clave: 'kgHa', nombre: 'Kilos por hectárea', texto: (n) => `${numero(n, 0)} kg` },
  { clave: 'lluvia', nombre: 'Lluvia', texto: (n) => `${numero(n, 0)} mm` },
  { clave: 'agua', nombre: 'Agua gastada', texto: (n) => `${numero(n, 0)} m³` },
  { clave: 'gastos', nombre: 'Gastos', texto: euros },
  { clave: 'ingresos', nombre: 'Ingresos', texto: euros },
  { clave: 'resultado', nombre: 'Resultado', texto: euros },
];

@Component({
  selector: 'app-comparar',
  imports: [Cabecera, Campanas, Esqueleto, Reparto],
  template: `
    <app-cabecera titulo="Comparar campañas" />
    <app-campanas [(ano)]="ano" />
    <p class="apagado">Con las dos anteriores. La elegida es la más oscura.</p>
    @if (!medidas()) {
      <app-esqueleto [filas]="6" />
    } @else {
      @for (m of medidas(); track m.nombre) {
        <section class="tarjeta entra" [style.--i]="$index">
          <h2>{{ m.nombre }}</h2>
          <app-reparto [partes]="m.partes" />
        </section>
      }
    }
  `,
  styles: `
    h2 {
      font-size: 18px;
    }
  `,
})
export class Comparar {
  private readonly ajustes = inject(AjustesFinca);
  private readonly lluvia = inject(LluviaDiaria);
  protected readonly ano = linkedSignal(() => this.ajustes.campanaActual());
  private readonly datos = enVivo(
    async (bd) => ({
      cosechas: await bd.cosechas.toArray(),
      zonas: await bd.zonas.toArray(),
      consumos: consumos((await bd.contador_lecturas.toArray()).filter((l) => !l.borrado_en)),
      apuntes: apuntes(
        await bd.movimientos.toArray(),
        await bd.labores.toArray(),
        await bd.cosechas.toArray(),
      ),
    }),
    undefined,
  );

  constructor() {
    effect(() => {
      const mes = this.ajustes.valor().campana_mes;
      const { desde } = rangoCampana(this.ano() - CAMPANAS + 1, mes);
      void this.lluvia.pedir(desde, rangoCampana(this.ano(), mes).hasta);
    });
  }

  protected readonly medidas = computed(() => {
    const datos = this.datos();
    const lluvia = this.lluvia.dias();
    if (!datos || !lluvia) return null;
    const mes = this.ajustes.valor().campana_mes;
    const campanas = [...Array(CAMPANAS).keys()].map((i) => {
      const ano = this.ano() - i;
      return {
        nombre: this.ajustes.nombreCampana(ano),
        suave: i > 0,
        valores: balance({ ...datos, lluvia }, ano, mes),
      };
    });
    return MEDIDAS.map((m) => ({
      nombre: m.nombre,
      partes: campanas.map(({ nombre, suave, valores }): Parte => {
        const v = valores[m.clave];
        return { nombre, suave, valor: v ?? 0, texto: v === null ? 'Sin datos' : m.texto(v) };
      }),
    }));
  });
}
