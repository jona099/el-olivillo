import { inject } from '@angular/core';
import { MatIconRegistry } from '@angular/material/icon';
import { DomSanitizer } from '@angular/platform-browser';
import {
  mdiAccountCircleOutline,
  mdiCrosshairsGps,
  mdiMapOutline,
  mdiNotebookOutline,
  mdiVectorPolygon,
  mdiArrowLeft,
  mdiBasketOutline,
  mdiCalendarCheckOutline,
  mdiCameraPlusOutline,
  mdiAlertCircleOutline,
  mdiCheckCircle,
  mdiEyeOffOutline,
  mdiEyeOutline,
  mdiInformationOutline,
  mdiCheckboxBlankCircleOutline,
  mdiCashMinus,
  mdiClose,
  mdiCloudAlertOutline,
  mdiCloudCheckOutline,
  mdiCloudOffOutline,
  mdiCloudSyncOutline,
  mdiDeleteOutline,
  mdiNotebookEditOutline,
  mdiPlus,
  mdiSack,
  mdiSpray,
  mdiTractorVariant,
  mdiWaterOutline,
  mdiWeatherCloudy,
  mdiWeatherFog,
  mdiWeatherLightning,
  mdiWeatherPartlyCloudy,
  mdiWeatherRainy,
  mdiWeatherSnowy,
  mdiWeatherSunny,
  mdiWeatherWindy,
  mdiSnowflake,
} from '@mdi/js';

/** Los iconos van dentro del código para que se vean también sin cobertura. */
const ICONOS: Record<string, string> = {
  'con-red': mdiCloudCheckOutline,
  'sin-red': mdiCloudOffOutline,
  sincronizando: mdiCloudSyncOutline,
  alerta: mdiCloudAlertOutline,
  cuenta: mdiAccountCircleOutline,
  volver: mdiArrowLeft,
  plano: mdiMapOutline,
  labores: mdiNotebookOutline,
  tareas: mdiCalendarCheckOutline,
  'por-hacer': mdiCheckboxBlankCircleOutline,
  hecha: mdiCheckCircle,
  exito: mdiCheckCircle,
  error: mdiAlertCircleOutline,
  info: mdiInformationOutline,
  ver: mdiEyeOutline,
  'no-ver': mdiEyeOffOutline,
  ubicacion: mdiCrosshairsGps,
  forma: mdiVectorPolygon,
  anadir: mdiPlus,
  camara: mdiCameraPlusOutline,
  quitar: mdiClose,
  borrar: mdiDeleteOutline,
  riego: mdiWaterOutline,
  abono: mdiSack,
  tratamiento: mdiSpray,
  cosecha: mdiBasketOutline,
  gasto: mdiCashMinus,
  tractor: mdiTractorVariant,
  sol: mdiWeatherSunny,
  'sol-nubes': mdiWeatherPartlyCloudy,
  nubes: mdiWeatherCloudy,
  niebla: mdiWeatherFog,
  lluvia: mdiWeatherRainy,
  nieve: mdiWeatherSnowy,
  tormenta: mdiWeatherLightning,
  viento: mdiWeatherWindy,
  helada: mdiSnowflake,
  otra: mdiNotebookEditOutline,
};

export function registrarIconos(): void {
  const registro = inject(MatIconRegistry);
  const sanitizer = inject(DomSanitizer);
  for (const [nombre, trazo] of Object.entries(ICONOS)) {
    registro.addSvgIconLiteral(
      nombre,
      sanitizer.bypassSecurityTrustHtml(
        `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="${trazo}"/></svg>`,
      ),
    );
  }
}
