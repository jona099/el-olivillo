import { Injectable, computed, inject } from '@angular/core';
import { campanaDe, nombreCampana } from '../calculos/campana';
import type { Ajustes } from './bd-local';
import { enVivo } from './en-vivo';
import { hoy } from './fechas';
import { ParcelaActiva } from './parcela';

/** Una bomba de 1 CV da 0,74 kW en el eje y, con un rendimiento normal, gasta casi 1 kW de la red. */
export const AJUSTES_INICIALES: Pick<
  Ajustes,
  'bomba_kw' | 'caudal_m3h' | 'anillos_aviso' | 'campana_mes'
> = { bomba_kw: 0.98, caudal_m3h: null, anillos_aviso: null, campana_mes: 10 };

@Injectable({ providedIn: 'root' })
export class AjustesFinca {
  private readonly parcela = inject(ParcelaActiva);
  private readonly todos = enVivo((bd) => bd.ajustes.toArray(), []);
  readonly valor = computed(
    () =>
      this.todos().find((a) => a.id === this.parcela.parcela()?.id && !a.borrado_en) ??
      AJUSTES_INICIALES,
  );
  readonly campanaActual = computed(() => campanaDe(hoy(), this.valor().campana_mes));
  readonly nombreCampana = (ano: number) => nombreCampana(ano, this.valor().campana_mes);
}
