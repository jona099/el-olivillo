import { DatePipe, DecimalPipe } from '@angular/common';
import { Component, computed, inject } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { RouterLink } from '@angular/router';
import { nombreDia } from '../core/fechas';
import { Cabecera } from '../ui/cabecera';
import { Esqueleto } from '../ui/esqueleto';
import { Ocupado } from '../ui/ocupado';
import { Sello } from '../ui/sello';
import { Vacio } from '../ui/vacio';
import { cielo } from './cielo';
import { Previsiones } from './previsiones';

@Component({
  selector: 'app-tiempo',
  imports: [
    DatePipe,
    DecimalPipe,
    RouterLink,
    MatButtonModule,
    MatIconModule,
    Cabecera,
    Esqueleto,
    Ocupado,
    Sello,
    Vacio,
  ],
  templateUrl: './tiempo.html',
  styleUrl: './tiempo.scss',
})
export class Tiempo {
  protected readonly previsiones = inject(Previsiones);
  protected readonly nombreDia = (fecha: string) => nombreDia(fecha, this.previsiones.dia());

  protected readonly dias = computed(() => {
    const datos = this.previsiones.guardada()?.datos;
    if (!datos) return [];
    const { daily, hourly } = datos;
    const hoy = this.previsiones.dia();
    const ahora = `${hoy}T${String(new Date().getHours()).padStart(2, '0')}:00`;
    const horas = hourly.time.map((time, i) => ({
      time,
      hora: time.slice(11),
      temperatura: hourly.temperature_2m[i],
      lluvia: hourly.precipitation[i],
      probabilidad: hourly.precipitation_probability[i],
      viento: hourly.wind_gusts_10m[i],
    }));
    return daily.time
      .map((fecha, i) => ({
        fecha,
        cielo: cielo(daily.weather_code[i]),
        min: daily.temperature_2m_min[i],
        max: daily.temperature_2m_max[i],
        lluvia: daily.precipitation_sum[i],
        viento: daily.wind_gusts_10m_max[i],
        horas: horas.filter((h) => h.time.startsWith(fecha) && h.time >= ahora),
      }))
      .filter((d) => d.fecha >= hoy);
  });
}
