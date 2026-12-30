import { Component, computed, inject, input } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { RouterLink } from '@angular/router';
import { aguaEntre, consumos, tocaRegar } from '../calculos/agua';
import { costeRiego, duracion } from '../calculos/luz';
import { AjustesFinca } from '../core/ajustes';
import type { RiegoProgramado } from '../core/bd-local';
import { enVivo } from '../core/en-vivo';
import { fechaCorta, hoy, nombreDia, sumar } from '../core/fechas';
import { euros, mesTexto, numero } from '../core/formato';
import { ParcelaActiva } from '../core/parcela';
import { Precios } from '../core/precios';
import { DIAS } from '../fichas/campos';
import { type Barra, Barras } from '../ui/barras';
import { Cabecera } from '../ui/cabecera';
import { Esqueleto } from '../ui/esqueleto';
import { type Fila, ListaFilas } from '../ui/filas';
import { Vacio } from '../ui/vacio';

const DIAS_VISTA = 7;
const MEDIDAS_GRAFICA = 12;

@Component({
  selector: 'app-agua',
  imports: [RouterLink, MatButtonModule, Barras, Cabecera, Esqueleto, ListaFilas, Vacio],
  templateUrl: './agua.html',
  styleUrl: './agua.scss',
})
export class Agua {
  /** ?ver=pozo o ?ver=contador; sin nada, los riegos. */
  readonly ver = input<string>();
  protected readonly apartado = computed(() => this.ver() ?? 'riegos');

  protected readonly parcela = inject(ParcelaActiva);
  protected readonly ajustes = inject(AjustesFinca);
  private readonly precios = inject(Precios);
  protected readonly fechaCorta = fechaCorta;
  protected readonly numero = numero;

  private readonly zonas = enVivo((bd) => bd.zonas.toArray(), []);
  private readonly programados = enVivo((bd) => bd.riegos_programados.toArray(), undefined);
  private readonly pozo = enVivo((bd) => bd.pozo_lecturas.orderBy('fecha').toArray(), undefined);
  private readonly contador = enVivo((bd) => bd.contador_lecturas.toArray(), undefined);
  private readonly riegosHechos = enVivo(
    (bd) => bd.labores.filter((l) => l.tipo === 'riego' && !l.borrado_en).toArray(),
    [],
  );
  protected readonly cargando = computed(
    () => !this.programados() || !this.pozo() || !this.contador(),
  );

  private zona(id: string | null): string {
    return this.zonas().find((z) => z.id === id)?.nombre ?? 'Toda la finca';
  }

  // ─── Riegos ───
  private readonly vivos = computed(() => (this.programados() ?? []).filter((r) => !r.borrado_en));
  protected readonly proximos = computed(() => {
    const dia = hoy();
    const { bomba_kw, caudal_m3h } = this.ajustes.valor();
    const porDia = this.precios.porDia();
    return [...Array(DIAS_VISTA).keys()]
      .map((i) => sumar(dia, i, 'dias'))
      .map((fecha) => ({
        fecha,
        nombre: nombreDia(fecha, dia),
        riegos: this.vivos()
          .filter((r) => tocaRegar(r, fecha))
          .flatMap((r) =>
            r.tramos.map((t) => {
              const minutos = duracion(t);
              const coste = costeRiego(porDia, fecha, t.desde, minutos, bomba_kw);
              return {
                clave: `${r.id}/${t.desde}`,
                hora: t.desde,
                texto: `${t.desde} a ${t.hasta}`,
                zona: this.zona(r.zona_id),
                detalle: [
                  coste !== null && euros(coste),
                  caudal_m3h && `${numero((caudal_m3h * minutos) / 60, 1)}\u00a0m³`,
                ]
                  .filter(Boolean)
                  .join(' · '),
                hecho: this.riegosHechos().some(
                  (l) =>
                    l.fecha === fecha &&
                    l.hora === t.desde &&
                    (l.zona_id ?? null) === (r.zona_id ?? null),
                ),
                apuntar: {
                  tipo: 'riego',
                  zona_id: r.zona_id,
                  fecha,
                  hora: t.desde,
                  horas: Math.round((minutos / 60) * 100) / 100,
                },
              };
            }),
          )
          .sort((a, b) => a.hora.localeCompare(b.hora)),
      }))
      .filter((d) => d.riegos.length);
  });
  protected readonly esHoy = (fecha: string) => fecha === hoy();
  protected readonly filasRiegos = computed<Fila[]>(() =>
    this.vivos().map((r) => ({
      id: r.id,
      enlace: ['/ficha', 'riego', r.id],
      icono: 'programar',
      titulo: this.zona(r.zona_id),
      linea: `${textoDias(r)} · ${r.tramos.map((t) => `${t.desde} a ${t.hasta}`).join(' y ')}`,
      aviso: r.activo ? null : 'Parado',
    })),
  );

  // ─── Pozo ───
  private readonly medidas = computed(() => (this.pozo() ?? []).filter((p) => !p.borrado_en));
  protected readonly nivel = computed(() => {
    const [antes, ultima] = [undefined, ...this.medidas()].slice(-2);
    if (!ultima) return null;
    const cambio = antes ? ultima.anillos - antes.anillos : 0;
    const limite = this.ajustes.valor().anillos_aviso;
    return {
      ...ultima,
      bajo: limite !== null && ultima.anillos >= limite,
      cambio: !antes
        ? ''
        : !cambio
          ? 'Igual que la vez anterior.'
          : `El agua ha ${cambio > 0 ? 'bajado' : 'subido'} ${numero(Math.abs(cambio), 1)} ${Math.abs(cambio) === 1 ? 'anillo' : 'anillos'} desde el ${fechaCorta(antes.fecha)}.`,
    };
  });
  protected readonly graficaPozo = computed<Barra[]>(() =>
    this.medidas()
      .slice(-MEDIDAS_GRAFICA)
      .map((p, i, todas) => ({
        eje: i === 0 || i === todas.length - 1 ? p.fecha.slice(8) + '/' + p.fecha.slice(5, 7) : '',
        nombre: fechaCorta(p.fecha),
        valor: p.anillos,
        texto: `${numero(p.anillos, 1)} a la vista`,
      })),
  );
  protected readonly filasPozo = computed<Fila[]>(() =>
    [...this.medidas()].reverse().map((p) => ({
      id: p.id,
      enlace: ['/ficha', 'pozo', p.id],
      icono: 'pozo',
      titulo: fechaCorta(p.fecha),
      linea: p.nota,
      dato: numero(p.anillos, 1),
    })),
  );

  // ─── Contador ───
  private readonly lecturas = computed(() => (this.contador() ?? []).filter((l) => !l.borrado_en));
  private readonly gastado = computed(() => consumos(this.lecturas()));
  protected readonly ultimaLectura = computed(
    () =>
      [...this.lecturas()].sort(
        (a, b) => b.fecha.localeCompare(a.fecha) || b.lectura_m3 - a.lectura_m3,
      )[0],
  );
  protected readonly ultimoConsumo = computed(() => this.gastado().at(-1));
  protected readonly graficaContador = computed<Barra[]>(() => {
    const lista = this.gastado();
    if (!lista.length) return [];
    const mes = hoy().slice(0, 7);
    return [...Array(12).keys()].map((i) => {
      const inicio = sumar(`${mes}-01`, i - 11, 'meses');
      const fin = sumar(sumar(inicio, 1, 'meses'), -1, 'dias');
      // Antes de la primera lectura y después de la última no se sabe.
      const hay = fin > lista[0].desde && inicio <= lista.at(-1)!.hasta;
      const m3 = aguaEntre(lista, { desde: inicio, hasta: fin });
      const nombre = mesTexto(inicio.slice(0, 7));
      return {
        eje: nombre[0].toUpperCase(),
        nombre,
        valor: hay ? m3 : null,
        texto: hay ? `${numero(m3, 1)} m³` : 'Sin lecturas',
      };
    });
  });
  protected readonly filasContador = computed<Fila[]>(() => {
    const porId = new Map(this.gastado().map((c) => [c.id, c.m3]));
    return [...this.lecturas()]
      .sort((a, b) => b.fecha.localeCompare(a.fecha) || b.lectura_m3 - a.lectura_m3)
      .map((l) => {
        const m3 = porId.get(l.id);
        return {
          id: l.id,
          enlace: ['/ficha', 'contador', l.id],
          icono: 'contador',
          titulo: `${numero(l.lectura_m3, 3)} m³`,
          linea: fechaCorta(l.fecha) + (l.nota ? ` · ${l.nota}` : ''),
          dato: m3 ? `+${numero(m3, 1)} m³` : undefined,
          aviso: m3 === null ? 'Marca menos que antes' : null,
        };
      });
  });
}

function textoDias({ dias }: RiegoProgramado): string {
  return dias.length === 7 ? 'Todos los días' : dias.map((d) => DIAS[d - 1]).join(', ');
}
