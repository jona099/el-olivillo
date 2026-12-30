import type { Cosecha, Zona } from '../core/bd-local';
import { type Consumo, aguaEntre } from './agua';
import { dentro, rangoCampana } from './campana';
import { type Apunte, sumarImporte } from './cuentas';
import { type DiaLluvia, sumarLluvia } from './lluvia';

export interface DatosFinca {
  cosechas: Cosecha[];
  zonas: Zona[];
  consumos: Consumo[];
  lluvia: DiaLluvia[];
  apuntes: Apunte[];
}

/** Null: no hay con qué calcularlo, que no es lo mismo que cero. */
export interface Balance {
  kilos: number | null;
  kgArbol: number | null;
  kgHa: number | null;
  lluvia: number | null;
  agua: number | null;
  gastos: number | null;
  ingresos: number | null;
  resultado: number | null;
}

export function balance(d: DatosFinca, ano: number, mes: number): Balance {
  const rango = rangoCampana(ano, mes);
  const cosechas = d.cosechas.filter((c) => !c.borrado_en && dentro(c.fecha, rango));
  const lluvia = d.lluvia.filter((l) => dentro(l.fecha, rango));
  const apuntes = d.apuntes.filter((a) => dentro(a.fecha, rango));
  const hayAgua = d.consumos.some((c) => c.hasta >= rango.desde && c.desde < rango.hasta);

  /** Kilos de las zonas en que se conoce esa medida, entre el total de ella. */
  const por = (medida: (z: Zona) => number | null): number | null => {
    const kilos = new Map<string, number>();
    for (const c of cosechas)
      if (c.zona_id) kilos.set(c.zona_id, (kilos.get(c.zona_id) ?? 0) + c.kilos);
    let [arriba, abajo] = [0, 0];
    for (const z of d.zonas) {
      const m = medida(z);
      if (!kilos.has(z.id) || !m) continue;
      arriba += kilos.get(z.id)!;
      abajo += m;
    }
    return abajo ? arriba / abajo : null;
  };

  const gastos = apuntes.length ? sumarImporte(apuntes, 'gasto') : null;
  const ingresos = apuntes.length ? sumarImporte(apuntes, 'ingreso') : null;
  return {
    kilos: cosechas.length ? cosechas.reduce((s, c) => s + c.kilos, 0) : null,
    kgArbol: por((z) => z.arboles),
    kgHa: por((z) => z.superficie_m2 / 10_000),
    lluvia: lluvia.length ? sumarLluvia(lluvia) : null,
    agua: hayAgua ? aguaEntre(d.consumos, rango) : null,
    gastos,
    ingresos,
    resultado: gastos === null ? null : Math.round((ingresos! - gastos) * 100) / 100,
  };
}
