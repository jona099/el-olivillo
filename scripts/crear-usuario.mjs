// Crea un usuario ya confirmado en Supabase.
// Uso: npm run crear-usuario   (lee SUPABASE_URL y SUPABASE_SECRET_KEY de .env.local)
import { createInterface } from 'node:readline/promises';
import { Writable } from 'node:stream';
import { createClient } from '@supabase/supabase-js';

const { SUPABASE_URL, SUPABASE_SECRET_KEY } = process.env;
if (!SUPABASE_URL || !SUPABASE_SECRET_KEY) {
  console.error('Faltan SUPABASE_URL o SUPABASE_SECRET_KEY en .env.local (mira .env.example).');
  process.exit(1);
}
if (!process.stdin.isTTY) {
  console.error('Ejecuta este script en una terminal interactiva.');
  process.exit(1);
}

let oculto = false;
const salida = new Writable({
  write(trozo, _codificacion, listo) {
    if (!oculto) process.stdout.write(trozo);
    listo();
  },
});
const rl = createInterface({ input: process.stdin, output: salida, terminal: true });

async function preguntarOculto(texto) {
  process.stdout.write(texto);
  oculto = true;
  const respuesta = await rl.question('');
  oculto = false;
  process.stdout.write('\n');
  return respuesta;
}

const nombre = (await rl.question('Nombre: ')).trim();
const email = (await rl.question('Email: ')).trim();
const clave = await preguntarOculto('Contraseña (no se muestra): ');
const repetida = await preguntarOculto('Repite la contraseña: ');
rl.close();

if (!nombre || !email) {
  console.error('El nombre y el email son obligatorios.');
  process.exit(1);
}
if (clave.length < 10 || clave !== repetida) {
  console.error('La contraseña debe tener al menos 10 caracteres y coincidir las dos veces.');
  process.exit(1);
}

const supabase = createClient(SUPABASE_URL, SUPABASE_SECRET_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
});
const { data, error } = await supabase.auth.admin.createUser({
  email,
  password: clave,
  email_confirm: true,
  user_metadata: { nombre },
});
if (error) {
  console.error(`No se ha creado el usuario: ${error.message}`);
  process.exit(1);
}
console.log(`Usuario creado: ${data.user.email}`);
