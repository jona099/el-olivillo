// Sube a Supabase el perímetro y las zonas de privado/plano.json (carpeta que no va a GitHub).
// Uso: npm run cargar-plano   (lee SUPABASE_URL y SUPABASE_SECRET_KEY de .env.local)
import { readFileSync } from 'node:fs';
import { createClient } from '@supabase/supabase-js';

const { SUPABASE_URL, SUPABASE_SECRET_KEY } = process.env;
if (!SUPABASE_URL || !SUPABASE_SECRET_KEY) {
  console.error('Faltan SUPABASE_URL o SUPABASE_SECRET_KEY en .env.local (mira .env.example).');
  process.exit(1);
}
const plano = JSON.parse(readFileSync(new URL('../privado/plano.json', import.meta.url), 'utf8'));
const supabase = createClient(SUPABASE_URL, SUPABASE_SECRET_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
});
async function pedir(consulta) {
  const { data, error } = await consulta;
  if (!error) return data;
  console.error(`Error de Supabase: ${error.message}`);
  process.exit(1);
}

const parcelas = await pedir(supabase.from('parcelas').select('id, nombre'));
if (parcelas.length !== 1) {
  console.error(`Se esperaba una parcela y hay ${parcelas.length}.`);
  process.exit(1);
}
for (const tabla of ['recintos', 'zonas']) {
  const yaHay = await pedir(supabase.from(tabla).select('id').limit(1));
  if (yaHay.length) {
    console.log(`${tabla}: ya hay datos, no se toca nada.`);
    continue;
  }
  const filas = plano[tabla].map((f) => ({ ...f, parcela_id: parcelas[0].id }));
  await pedir(supabase.from(tabla).insert(filas));
  console.log(`${tabla}: ${filas.length} añadidos a ${parcelas[0].nombre}.`);
}
