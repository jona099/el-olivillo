import type { Poda, TipoZona } from '../core/bd-local';

export const MESES = [
  'enero',
  'febrero',
  'marzo',
  'abril',
  'mayo',
  'junio',
  'julio',
  'agosto',
  'septiembre',
  'octubre',
  'noviembre',
  'diciembre',
];

/** ¿Ese mes (1 a 12) entra en la época? La que acaba antes de empezar pasa por fin de año. */
export function enEpoca(p: Pick<Poda, 'mes_inicio' | 'mes_fin'>, mes: number): boolean {
  return p.mes_inicio <= p.mes_fin
    ? mes >= p.mes_inicio && mes <= p.mes_fin
    : mes >= p.mes_inicio || mes <= p.mes_fin;
}

/** Primer día de la próxima época, o de la actual si ya ha empezado. */
export function proximaEpoca(p: Pick<Poda, 'mes_inicio' | 'mes_fin'>, hoy: string): string {
  const [ano, mes] = hoy.split('-').map(Number);
  if (enEpoca(p, mes)) return hoy;
  const enAno = p.mes_inicio > mes ? ano : ano + 1;
  return `${enAno}-${String(p.mes_inicio).padStart(2, '0')}-01`;
}

type Propuesta = Pick<Poda, 'nombre' | 'mes_inicio' | 'mes_fin' | 'evita_heladas' | 'nota'>;

/** Punto de partida orientativo para interior de Castilla-La Mancha; cada finca lo ajusta. */
export const PROPUESTAS: Partial<Record<TipoZona, Propuesta[]>> = {
  olivar: [
    {
      nombre: 'Poda del olivo',
      mes_inicio: 2,
      mes_fin: 4,
      evita_heladas: true,
      nota: 'Después de la cosecha y pasado lo peor del frío, antes de la floración.',
    },
  ],
  frutales: [
    {
      nombre: 'Poda de pepita (manzano, peral)',
      mes_inicio: 12,
      mes_fin: 2,
      evita_heladas: true,
      nota: 'En parada invernal.',
    },
    {
      nombre: 'Poda de hueso (cerezo, ciruelo, albaricoquero…)',
      mes_inicio: 8,
      mes_fin: 9,
      evita_heladas: false,
      nota: 'Tras la cosecha y con tiempo seco: cicatrizan mejor y enferman menos.',
    },
  ],
  nogales: [
    {
      nombre: 'Poda del nogal',
      mes_inicio: 11,
      mes_fin: 12,
      evita_heladas: true,
      nota: 'Tras caer la hoja. A final de invierno y en primavera los cortes sangran mucho.',
    },
  ],
  vina: [
    {
      nombre: 'Poda de la vid',
      mes_inicio: 1,
      mes_fin: 3,
      evita_heladas: true,
      nota: 'Más tarde en las zonas con heladas de primavera.',
    },
  ],
  seto: [
    {
      nombre: 'Poda fuerte de adelfas y setos',
      mes_inicio: 2,
      mes_fin: 3,
      evita_heladas: true,
      nota: 'La adelfa es tóxica: guantes, y no quemar ni dar los restos a los animales.',
    },
    {
      nombre: 'Recorte de setos',
      mes_inicio: 9,
      mes_fin: 10,
      evita_heladas: false,
      nota: 'Pasada la cría de las aves.',
    },
  ],
};
