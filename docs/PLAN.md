# El Olivillo: plan de implementación

Fecha: 30/12/2026. Datos externos comprobados ese día, salvo donde se indica.

## 1. Decisiones técnicas

| Área          | Elección                                                | Motivo                                                             |
| ------------- | ------------------------------------------------------- | ------------------------------------------------------------------ |
| Frontend      | Angular 22 (standalone, signals) + TypeScript estricto  | Versión activa, con soporte hasta 06/2028                          |
| Componentes   | Angular Material 22, tema propio                        | Pedido por ti. Botones grandes y buen contraste para usarla al sol |
| PWA           | `@angular/service-worker`                               | Instalación, arranque sin red y recepción de avisos                |
| Datos locales | IndexedDB con Dexie                                     | Guarda datos y fotos en el móvil                                   |
| Backend       | Supabase: Postgres, Auth, Storage, Edge Functions, Cron | Pedido por ti                                                      |
| Mapa          | Leaflet + Geoman (dibujo de polígonos)                  | Libre y sin clave de API                                           |
| Exportación   | ExcelJS y pdfmake, cargados solo al exportar            | Funcionan en el propio móvil, también sin red                      |
| Publicación   | GitHub Actions → GitHub Pages                           | Pedido por ti                                                      |

### Integraciones

- **Luz.** No he encontrado API en preciokilovatio.com, y su aviso legal limita el scraping y la reproducción sistemática. La web cita como origen a Red Eléctrica, que sí tiene **API pública y sin clave** (`apidatos.ree.es`). Devuelve el PVPC hora a hora y admite llamadas desde el navegador. Usaremos esa y pondremos un enlace a preciokilovatio.com.
  - El precio de mañana se publica hacia las 20:15.
  - La API no declara la unidad. Por los valores es €/MWh; se divide entre 1000 y se contrasta con la web en la fase 5.
  - Vuestro peaje es **2.0TD** y la distribuidora, **UFD**. El 2.0TD fija los tramos (punta 10-14 h y 18-22 h; llano 8-10 h, 14-18 h y 22-24 h; valle 0-8 h, fines de semana y festivos nacionales), pero no el precio. Este depende de la comercializadora: si el contrato es PVPC se usa la API; si es de mercado libre, se configuran sus precios por tramo.
  - Opcional: consumo real por horas desde Datadis, la plataforma de las distribuidoras. Pide usuario y contraseña del titular, así que se valorará en la fase 5; importar su descarga sería la vía más simple.
- **Mapa.** El Catastro (WMS y WFS) y la ortofoto PNOA del IGN responden sin clave. Con la referencia catastral se intentará importar el contorno exacto en lugar de calcarlo de una imagen.
  - Google Maps queda como referencia visual o enlace "abrir en Google Maps". Integrarlo como fondo exige clave y cuenta de facturación, y sus condiciones restringen guardar los mapas para uso sin red.
- **Tiempo.** Open-Meteo: gratis para uso no comercial, hasta 10.000 llamadas al día, con atribución obligatoria.

## 2. Funcionamiento sin cobertura

Es lo que más condiciona el código, así que se construye antes que los módulos.

1. Las pantallas leen y escriben siempre en la base local.
2. Cada cambio entra en una cola de pendientes, con identificador (UUID) creado en el móvil para que un reintento no duplique registros.
3. Se sincroniza al abrir la app, al recuperar la red, cada pocos minutos con la app abierta y con un botón manual. No se depende de la sincronización en segundo plano, que iOS no ofrece.
4. Los borrados se marcan, no se eliminan, para que lleguen a los demás dispositivos.
5. Si dos personas editan el mismo registro, gana el último cambio que llega al servidor y la versión anterior queda en un historial.
6. Las fotos se comprimen a unos 300 KB y suben en una cola aparte.
7. Un indicador visible muestra: sincronizado, pendientes (n) o error.

Sin red también funcionan el plano (con una imagen guardada de la parcela), la última previsión y los últimos precios descargados. El primer inicio de sesión sí necesita conexión.

## 3. Modelo de datos

| Grupo      | Tablas                                                                                                                                  |
| ---------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| Acceso     | `perfiles`, `parcelas`, `miembros` (propietario / colaborador / lectura)                                                                |
| Plano      | `zonas` (tipo, polígono GeoJSON, superficie, cultivo, variedad, nº de árboles, marco, año de plantación)                                |
| Labores    | `labores` (tipo, zona, fecha, duración, nota, coste), `labor_detalle_tractor` (arado / rotavator / fumigadora, máquina, horas), `fotos` |
| Tareas     | `tareas` (fecha, zona, regla de repetición), `tareas_hechas`                                                                            |
| Agua       | `pozo_lecturas`, `contador_lecturas`, `riegos` (inicio, fin, zona), `riego_programado`                                                  |
| Luz        | `precios_luz`, `tarifas`                                                                                                                |
| Economía   | `movimientos` (gasto / ingreso, categoría), `cosechas` (campaña, zona, kilos, rendimiento graso, destino)                               |
| Clima      | `lluvia` (día, mm, manual o estimada), `avisos_config`                                                                                  |
| Inventario | `articulos`, `stock_movimientos`, `maquinas`, `mantenimientos`                                                                          |
| Cuaderno   | `tratamientos`, `aplicadores`, `productos_fito`                                                                                         |
| Poda       | `poda_reglas`, `poda_plan`                                                                                                              |
| Avisos     | `push_suscripciones`, `notificaciones`                                                                                                  |

- Todas llevan `parcela_id`, autor, fechas de creación y modificación, y marca de borrado.
- Seguridad a nivel de fila (RLS) en todas las tablas y en las fotos: solo acceden los miembros de la parcela.
- Un gasto anotado en una labor genera su movimiento en Cuentas, para no apuntarlo dos veces.
- Una **campaña** es configurable (por defecto, de octubre a septiembre): la cosecha de aceituna cruza el fin de año y comparar por año natural la partiría.

## 4. Fases

Cada fase termina con la app publicada y utilizable. Tamaño relativo: S, M, L.

### Fase 0. Cimientos (M)

- Actualizar Node: tienes 22.12.0 y Angular 22 pide 22.22.3 o superior (o 24.15+).
- Carpeta, repositorio, proyecto Angular, Material, PWA y linter.
- Proyecto Supabase en región UE, con migraciones SQL versionadas en el repositorio.
- GitHub Actions: compilar, probar y publicar. Ajuste de rutas para GitHub Pages.

**Hecho cuando:** la app vacía se abre desde una URL pública y se instala en el móvil.

### Fase 1. Acceso y base sin cobertura (L)

- Login con email y contraseña, y cambio de contraseña. Registro público cerrado: los 2 usuarios se crean con `npm run crear-usuario`.
- Parcela, miembros y RLS, con pruebas de que un extraño no ve nada.
- Base local, cola de sincronización, fotos e indicador de estado.

**Hecho cuando:** un registro con foto creado en modo avión aparece en otro dispositivo al volver la red, una sola vez.

### Fase 2. Plano por zonas (L)

- Contorno desde el Catastro o dibujado a mano, sobre ortofoto.
- Dibujar, editar y colorear zonas, con superficie calculada.
- Ficha de zona con historial y ubicación actual por GPS.

**Hecho cuando:** tu parcela real está dibujada y cada zona abre su ficha, también sin red.

### Fase 3. Labores y tareas (M)

- Botón "+" para apuntar una labor en pocos toques: riego, abono, tratamiento, cosecha, gasto o tractor.
- Tareas con zona y repetición (cada n días, semanas, meses o años), contando desde la fecha prevista o desde la última vez hecha.
- Completar una tarea puede crear su labor.

**Hecho cuando:** "desbrozar cada 3 meses" se completa y programa la siguiente.

**Primera versión útil: fases 0 a 3.** Conviene usarla en el campo unos días antes de seguir.

### Fase 4. Tiempo y notificaciones (M)

- Previsión de 7 días por hora en la parcela.
- Umbrales editables. Propuesta inicial: helada ≤ 0 °C, lluvia ≥ 10 mm/día, viento ≥ 40 km/h.
- Avisos en el móvil de tiempo y de tareas, enviados por una función programada en Supabase.

**Hecho cuando:** llega un aviso de prueba con la app cerrada en los dos Android.

### Fase 5. Agua y luz (M)

- Nivel del pozo según tu categorización, y lecturas del contador con consumo calculado.
- Calendario de riego con días y tramos horarios; varios tramos por día.
- Precio de la luz de hoy y mañana, y sugerencia de las horas seguidas más baratas para la duración de riego elegida.
- Coste estimado por riego: kW de la bomba × horas × precio.

**Hecho cuando:** los precios coinciden con preciokilovatio.com y un riego muestra litros y coste.

### Fase 6. Cuentas, cosecha y lluvia (M)

- Gastos e ingresos por categoría y zona; kilos y rendimiento por campaña.
- Lluvia por día y cantidad, con la estimación de Open-Meteo como ayuda.
- Comparativa entre años: producción, kilos por árbol o hectárea, lluvia, agua, gasto y resultado.

**Hecho cuando:** se comparan dos campañas en una misma gráfica.

### Fase 7. Inventario y cuaderno de campo (L)

- Herramientas, productos con existencias y caducidad, y aviso de existencias bajas.
- Maquinaria con mantenimiento por fecha u horas de uso, sumadas desde las labores de tractor.
- Tratamientos: fecha y hora, parcela y superficie, cultivo, plaga, producto y nº de registro, dosis, aplicador y carné, equipo, plazo de seguridad y eficacia.
- Un tratamiento confirmado no se edita: se rectifica dejando constancia.

**Hecho cuando:** se genera el cuaderno de una campaña en Excel y PDF y el tratamiento descuenta producto.

### Fase 8. Poda y exportación (M)

- Calendario de poda por cultivo, con reglas editables y ajuste por riesgo de helada previsto.
- Exportación a Excel y PDF de labores, cuentas, agua, cosecha, inventario y cuaderno.

**Hecho cuando:** cada listado se exporta con sus filtros y las reglas de poda están revisadas por ti.

### Fase 9. Cierre (S)

- Accesibilidad, rendimiento, prueba completa en móviles reales y prueba de restauración de la copia de seguridad.

## 5. Pruebas

- **Unitarias:** repetición de tareas, sincronización, coste de riego, consumo del contador y campañas.
- **Base de datos:** permisos RLS por cada rol.
- **De extremo a extremo (Playwright):** login, labor sin red y sincronización, tarea repetida y exportación.
- **Manuales en el campo:** cobertura mala, GPS y pantalla al sol.

## 6. Riesgos

| Riesgo                                                                                                                                                                                                                                                                              | Respuesta                                                                                                                                                                       |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Cuaderno en Castilla-La Mancha.** Desde el **01/01/2027** los usuarios profesionales deben registrar los fitosanitarios en formato electrónico. Según una nota de la Consejería recogida por ENCLM, vale una hoja de Excel y el cuaderno digital completo sigue siendo voluntario | La fase 7 exporta a Excel además de PDF. Hasta entonces, anotar los tratamientos en un Excel o en Apliagri / SGA_CEX. Confirmar los campos exigidos con la Junta                |
| Supabase gratis se pausa tras 1 semana sin actividad y **no incluye copias**                                                                                                                                                                                                        | Tareas diarias programadas y copia automática a un repositorio **privado** aparte. Alternativa: plan Pro, desde 25 $/mes                                                        |
| 1 GB para fotos en el plan gratis                                                                                                                                                                                                                                                   | Compresión: caben unas 3.000 fotos                                                                                                                                              |
| En GitHub gratis, Pages exige repositorio **público**                                                                                                                                                                                                                               | No subir datos de la finca, claves ni copias. Los datos quedan en Supabase tras el login. Con GitHub Pro el repositorio puede ser privado, aunque la web sigue siendo accesible |
| GitHub no vende dominios                                                                                                                                                                                                                                                            | Gratis: `usuario.github.io/el-olivillo`. Un dominio propio se compra aparte y se conecta                                                                                        |
| El móvil puede borrar datos locales no sincronizados                                                                                                                                                                                                                                | Pedir almacenamiento persistente y avisar si hay pendientes antiguos                                                                                                            |

## 7. Datos del proyecto

**Confirmado (30/12/2026)**

- Carpeta `C:\ProyectosAI\el-olivillo`; repositorio público en GitHub.
- 2 usuarios, ambos con Android, creados por script en Supabase.
- Peaje 2.0TD, distribuidora UFD. Castilla-La Mancha.

**Pendiente**

- Fase 2: referencia catastral, imagen del Catastro, ubicación en Google Maps y lista de zonas. Estos datos no se suben al repositorio.
- Fase 5: categorías del pozo, unidad del contador, potencia de la bomba y si el contrato es PVPC o de mercado libre.
- Fase 7: si aplicáis fitosanitarios de uso profesional.
- Fase 8: cultivos y variedades.
