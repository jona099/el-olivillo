import { DatePipe } from '@angular/common';
import { Component, computed, inject } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { RouterLink } from '@angular/router';
import { niveles } from '../calculos/luz';
import { enVivo } from '../core/en-vivo';
import { hoy, sumar } from '../core/fechas';
import { euros, numero } from '../core/formato';
import { ParcelaActiva } from '../core/parcela';
import { Precios } from '../core/precios';
import { cielo } from '../tiempo/cielo';
import { Previsiones } from '../tiempo/previsiones';
import { momento, saludo } from './momento';

const NIVEL = { barata: 'Luz barata', normal: 'Luz normal', cara: 'Luz cara' };
const ALERTA: Record<string, string> = { helada: 'Helada', lluvia: 'Lluvia', viento: 'Viento' };

/** El olivar con la luz que hay fuera y, en el suelo, lo que importa hoy. */
@Component({
  selector: 'app-hoy',
  imports: [DatePipe, RouterLink, MatIconModule],
  host: { '[class]': "'cielo-' + momento()" },
  template: `
    <div class="cielo">
      <span class="astro" aria-hidden="true"></span>
      <div class="lomas" aria-hidden="true">
        <img src="ilustraciones/olivar.svg" alt="" />
        <img src="ilustraciones/olivar.svg" alt="" />
      </div>
      <h1>{{ saludo() }}{{ nombre() ? ', ' + nombre() : '' }}</h1>
      <p>{{ fecha() | date: "EEEE, d 'de' MMMM" }}</p>
    </div>
    <ul aria-label="Resumen de hoy">
      <li>
        <a routerLink="/tareas">
          <mat-icon svgIcon="tareas" aria-hidden="true" />
          <strong>{{ pendientes() }}</strong>
          <span [class.ojo]="atrasadas()">
            {{ atrasadas() ? 'con atrasos' : 'para hacer hoy' }}
          </span>
        </a>
      </li>
      @if (tiempo(); as t) {
        <li>
          <a routerLink="/tiempo">
            <mat-icon [svgIcon]="t.icono" aria-hidden="true" />
            <strong>{{ t.grados }}</strong>
            <span [class.ojo]="t.alerta">{{ t.texto }}</span>
          </a>
        </li>
      }
      @if (luz(); as l) {
        <li>
          <a routerLink="/luz">
            <mat-icon svgIcon="luz" aria-hidden="true" />
            <strong>{{ l.precio }}</strong>
            <span [class.ojo]="l.cara">{{ l.texto }}</span>
          </a>
        </li>
      }
    </ul>
  `,
  styleUrl: './hoy.scss',
})
export class Hoy {
  private readonly precios = inject(Precios);
  private readonly previsiones = inject(Previsiones);
  private readonly parcela = inject(ParcelaActiva);

  protected readonly fecha = this.precios.ahora;
  protected readonly momento = computed(() => momento(this.fecha()));
  protected readonly saludo = computed(() => saludo(this.fecha().getHours()));
  protected readonly nombre = computed(() => this.parcela.nombreDe(undefined).split(' ')[0]);

  private readonly tareas = enVivo(
    (bd) => bd.tareas.filter((t) => !t.borrado_en && !t.hecha_en && t.fecha <= hoy()).toArray(),
    [],
  );
  protected readonly pendientes = computed(() => this.tareas().length);
  protected readonly atrasadas = computed(() => this.tareas().some((t) => t.fecha < hoy()));

  protected readonly tiempo = computed(() => {
    const d = this.previsiones.guardada()?.datos.daily;
    const dia = this.previsiones.dia();
    const i = d?.time.indexOf(dia) ?? -1;
    if (!d || i < 0) return null;
    const c = cielo(d.weather_code[i]);
    const manana = sumar(dia, 1, 'dias');
    const alerta = this.previsiones.alertas().find((a) => a.fecha <= manana);
    const grados = (n: number | null) => (n == null ? '–' : numero(n, 0));
    return {
      icono: alerta?.tipo ?? c.icono,
      grados: `${grados(d.temperature_2m_min[i])}/${grados(d.temperature_2m_max[i])}°`,
      alerta: !!alerta,
      texto: alerta ? `${ALERTA[alerta.tipo]} ${alerta.fecha === dia ? 'hoy' : 'mañana'}` : c.texto,
    };
  });

  protected readonly luz = computed(() => {
    const horas = this.precios.porDia().get(hoy())?.horas;
    const i = horas?.findIndex((h) => h.hora === this.precios.ahora().getHours()) ?? -1;
    if (!horas || i < 0) return null;
    const nivel = niveles(horas)[i];
    return { precio: euros(horas[i].precio), texto: NIVEL[nivel], cara: nivel === 'cara' };
  });
}
