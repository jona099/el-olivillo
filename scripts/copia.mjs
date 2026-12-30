// Guarda en privado/copias/ todos los datos y las fotos. Solo lee de Supabase.
// Uso: npm run copia   (lee SUPABASE_URL y SUPABASE_SECRET_KEY de .env.local)
import { mkdir, writeFile } from 'node:fs/promises';
import { createClient } from '@supabase/supabase-js';

const { SUPABASE_URL, SUPABASE_SECRET_KEY } = process.env;
if (!SUPABASE_URL || !SUPABASE_SECRET_KEY) {
  console.error('Faltan SUPABASE_URL o SUPABASE_SECRET_KEY en .env.local (mira .env.example).');
  process.exit(1);
}
const supabase = createClient(SUPABASE_URL, SUPABASE_SECRET_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
});
const PAGINA = 500;
// En el orden en que habría que volver a cargarlas.
const TABLAS =
  `perfiles parcelas miembros avisos_config ajustes recintos zonas maquinas mantenimientos
  articulos tareas labores fotos tareas_hechas pozo_lecturas contador_lecturas riegos_programados
  movimientos cosechas lluvia tratamientos stock_movimientos podas`.split(/\s+/);
// La clave de miembros son dos columnas.
const ORDEN = { miembros: ['parcela_id', 'usuario_id'] };

const carpeta = `privado/copias/${new Date().toISOString().slice(0, 19).replaceAll(':', '-')}`;
await mkdir(`${carpeta}/fotos`, { recursive: true });
let fallos = 0;
const datos = {};
for (const tabla of TABLAS) {
  datos[tabla] = [];
  for (let desde = 0; ; desde += PAGINA) {
    let consulta = supabase.from(tabla).select('*');
    for (const c of ORDEN[tabla] ?? ['id']) consulta = consulta.order(c);
    const { data, error } = await consulta.range(desde, desde + PAGINA - 1);
    if (error) {
      console.error(`${tabla}: ${error.message}`);
      fallos++;
      break;
    }
    datos[tabla].push(...data);
    if (data.length < PAGINA) break;
  }
}
await writeFile(`${carpeta}/datos.json`, JSON.stringify(datos, null, 1));

const fotos = datos.fotos.filter((f) => !f.borrado_en);
for (const f of fotos) {
  const { data, error } = await supabase.storage
    .from('fotos')
    .download(`${f.parcela_id}/${f.id}.jpg`);
  if (error) {
    // Puede no haberse subido todavía desde el móvil que la hizo.
    console.error(`Foto ${f.id}: ${error.message}`);
    fallos++;
  } else await writeFile(`${carpeta}/fotos/${f.id}.jpg`, Buffer.from(await data.arrayBuffer()));
}
const filas = Object.values(datos).reduce((n, t) => n + t.length, 0);
console.log(`Copia en ${carpeta}: ${filas} registros y ${fotos.length} fotos.`);
if (fallos) {
  console.error(`La copia está incompleta: ${fallos} fallos.`);
  process.exit(1);
}
