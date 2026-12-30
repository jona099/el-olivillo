import { Component, computed, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { RouterLink } from '@angular/router';
import { costeRiego, mejorHueco, niveles } from '../calculos/luz';
import { AjustesFinca } from '../core/ajustes';
import type { PreciosDia } from '../core/bd-local';
import { Conexion } from '../core/conexion';
import { fechaCorta, hoy, nombreDia, sumar } from '../core/fechas';
import { euros, horaTexto, kwh, numero } from '../core/formato';
import { Precios } from '../core/precios';
import { type Barra, Barras } from '../ui/barras';
import { Cabecera } from '../ui/cabecera';
import { Esqueleto } from '../ui/esqueleto';
import { Vacio } from '../ui/vacio';

const NIVEL = { barata: 'barata', normal: 'normal', cara: 'cara' } as const;

@Component({
  selector: 'app-luz',
  imports: [RouterLink, MatButtonModule, Barras, Cabecera, Esqueleto, Vacio],
  templateUrl: './luz.html',
  styleUrl: './luz.scss',
})
export class Luz {
  protected readonly precios = inject(Precios);
  protected readonly ajustes = inject(AjustesFinca);
  protected readonly conexion = inject(Conexion);
  protected readonly euros = euros;
  protected readonly numero = numero;
  protected readonly kwh = kwh;
  protected readonly duraciones = [1, 2, 3, 4, 6, 8];
  protected readonly horas = signal(2);
  protected readonly vista = signal<'hoy' | 'manana' | 'proximas'>('hoy');

  private readonly instante = computed(() => {
    this.precios.ahora();
    return { fecha: hoy(), hora: new Date().getHours() };
  });
  protected readonly hoy = computed(() => this.precios.porDia().get(this.instante().fecha));
  protected readonly manana = computed(() =>
    this.precios.porDia().get(sumar(this.instante().fecha, 1, 'dias')),
  );

  protected readonly actual = computed(() => {
    const dia = this.hoy();
    const { hora } = this.instante();
    const i = dia?.horas.findIndex((h) => h.hora === hora) ?? -1;
    if (!dia || i < 0) return null;
    const { precio } = dia.horas[i];
    return {
      precio,
      tramo: `De ${horaTexto(hora)} a ${horaTexto(hora + 1)}`,
      nivel: NIVEL[niveles(dia.horas)[i]],
      baratas: dia.horas.filter((h) => h.precio < precio).length,
    };
  });

  private barras(dia: PreciosDia, conDia = false): Barra[] {
    const n = niveles(dia.horas);
    return dia.horas.map(({ hora, precio }, i) => ({
      eje: hora % 6 === 0 ? `${hora} h` : '',
      nombre: `${conDia ? nombreDia(dia.fecha, this.instante().fecha) + ', ' : ''}${horaTexto(hora)} a ${horaTexto(hora + 1)} · ${n[i]}`,
      valor: precio,
      texto: kwh(precio),
      tono: n[i],
    }));
  }

  protected readonly grafica = computed(() => {
    const [hoyDia, manana] = [this.hoy(), this.manana()];
    const { hora } = this.instante();
    if (this.vista() === 'manana') return { datos: manana ? this.barras(manana) : [], inicial: 0 };
    if (this.vista() === 'hoy')
      return {
        datos: hoyDia ? this.barras(hoyDia) : [],
        inicial: hoyDia?.horas.findIndex((h) => h.hora === hora) ?? 0,
      };
    const resto = hoyDia
      ? this.barras(hoyDia, true).filter((_, i) => hoyDia.horas[i].hora >= hora)
      : [];
    return { datos: [...resto, ...(manana ? this.barras(manana, true) : [])], inicial: 0 };
  });

  /** La más barata, la media y la más cara del día que se está viendo. */
  protected readonly cifras = computed(() => {
    const dia = this.vista() === 'manana' ? this.manana() : this.hoy();
    if (!dia) return null;
    const orden = [...dia.horas].sort((a, b) => a.precio - b.precio);
    return {
      min: orden[0],
      max: orden.at(-1)!,
      media: media(dia),
    };
  });
  protected readonly horaTexto = horaTexto;

  protected readonly comparacion = computed(() => {
    const [a, b] = [this.hoy(), this.manana()];
    if (!a || !b) return null;
    const cambio = Math.round((media(b) / media(a) - 1) * 100);
    if (!cambio) return 'Mañana costará lo mismo que hoy.';
    return `Mañana la luz será un ${Math.abs(cambio)} % más ${cambio < 0 ? 'barata' : 'cara'} de media.`;
  });

  protected readonly mejor = computed(() => {
    const dias = [this.hoy(), this.manana()].filter((d) => !!d);
    const { fecha, hora } = this.instante();
    // La hora empezada ya no vale entera.
    const siguiente =
      hora === 23 ? { fecha: sumar(fecha, 1, 'dias'), hora: 0 } : { fecha, hora: hora + 1 };
    const h = mejorHueco(dias, this.horas(), siguiente);
    if (!h) return null;
    const kw = this.ajustes.valor().bomba_kw;
    const coste = h.medio * this.horas() * kw;
    const ahora = costeRiego(this.precios.porDia(), fecha, horaTexto(hora), this.horas() * 60, kw);
    return {
      cuando: `${nombreDia(h.fecha, fecha)}, de ${horaTexto(h.hora)} a ${horaTexto(h.hora + this.horas())}`,
      coste,
      ahora,
    };
  });

  protected readonly fecha = computed(() => fechaCorta(this.instante().fecha));

  protected async reintentar(): Promise<void> {
    await this.precios.pedir(hoy(), true);
  }
}

const media = (d: PreciosDia) => d.horas.reduce((s, h) => s + h.precio, 0) / d.horas.length;
