// Crea la parcela, si no existe, y añade a ella a todos los usuarios que aún no estén.
// Uso: npm run crear-parcela   (lee SUPABASE_URL y SUPABASE_SECRET_KEY de .env.local)
import { createInterface } from 'node:readline/promises';
import { createClient } from '@supabase/supabase-js';

const { SUPABASE_URL, SUPABASE_SECRET_KEY } = process.env;
if (!SUPABASE_URL || !SUPABASE_SECRET_KEY) {
  console.error('Faltan SUPABASE_URL o SUPABASE_SECRET_KEY en .env.local (mira .env.example).');
  process.exit(1);
}
const supabase = createClient(SUPABASE_URL, SUPABASE_SECRET_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
});
async function pedir(consulta) {
  const { data, error } = await consulta;
  if (!error) return data;
  console.error(`Error de Supabase: ${error.message}`);
  process.exit(1);
}

const perfiles = await pedir(supabase.from('perfiles').select('id, nombre'));
const parcelas = await pedir(supabase.from('parcelas').select('id, nombre').order('id'));
if (parcelas.length > 1) {
  console.error('Ya hay más de una parcela; este script solo sirve para la primera.');
  process.exit(1);
}
let parcela = parcelas[0];
const miembros = parcela ? await pedir(supabase.from('miembros').select('usuario_id')) : [];
const nuevos = perfiles.filter((p) => !miembros.some((m) => m.usuario_id === p.id));

const rl = createInterface({ input: process.stdin, output: process.stdout });
const nombre =
  parcela?.nombre ?? ((await rl.question('Nombre [El Olivillo]: ')).trim() || 'El Olivillo');
console.log(`Parcela: ${nombre}${parcela ? ' (ya existe)' : ''}`);
console.log(`Propietarios que se añaden: ${nuevos.map((p) => p.nombre).join(', ') || 'ninguno'}`);
const respuesta = (await rl.question('¿Continuar? (s/n): ')).trim().toLowerCase();
rl.close();
if (respuesta !== 's') process.exit(0);

parcela ??= await pedir(supabase.from('parcelas').insert({ nombre }).select().single());
if (nuevos.length)
  await pedir(
    supabase
      .from('miembros')
      .insert(
        nuevos.map((p) => ({ parcela_id: parcela.id, usuario_id: p.id, rol: 'propietario' })),
      ),
  );
console.log('Hecho.');
