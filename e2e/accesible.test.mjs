// Todas las pantallas en un móvil estrecho: que no se salgan de ancho y que pasen axe.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { test } from 'node:test';
import { crearZona, datos, dia, movil } from './entorno.mjs';

const AXE = readFileSync(createRequire(import.meta.url).resolve('axe-core/axe.min.js'), 'utf8');
const ZONA = '40000000-0000-4000-8000-000000000003';
const id = (n) => `50000000-0000-4000-8000-0000000000${String(n).padStart(2, '0')}`;

function sembrar() {
  crearZona({ id: ZONA, nombre: 'Nogales del camino de la acequia vieja' });
  const parcela_id = datos.parcelas[0].id;
  const poner = (tabla, n, fila) =>
    datos[tabla].set(id(n), {
      id: id(n),
      parcela_id,
      nota: '',
      creado_en: new Date().toISOString(),
      modificado_en: new Date().toISOString(),
      borrado_en: null,
      ...fila,
    });
  const texto = 'Cambio de aceite, filtros y engrase general';
  poner('pozo_lecturas', 1, { fecha: dia(-20), anillos: 4 });
  poner('pozo_lecturas', 2, { fecha: dia(), anillos: 5.5 });
  poner('contador_lecturas', 3, { fecha: dia(-90), lectura_m3: 12345.678 });
  poner('contador_lecturas', 4, { fecha: dia(), lectura_m3: 23456.789 });
  poner('riegos_programados', 5, {
    zona_id: ZONA,
    dias: [1, 2, 3, 4, 5, 6, 7],
    tramos: [
      { desde: '01:00', hasta: '03:00' },
      { desde: '22:00', hasta: '23:30' },
    ],
    desde: null,
    hasta: null,
    activo: true,
  });
  poner('movimientos', 6, {
    tipo: 'gasto',
    fecha: dia(),
    importe: 123456.78,
    categoria: 'maquinaria',
    zona_id: ZONA,
    concepto: texto,
  });
  poner('cosechas', 7, {
    fecha: dia(),
    zona_id: ZONA,
    producto: 'Aceituna cornicabra',
    kilos: 12345.5,
    rendimiento: 21.4,
    destino: 'Cooperativa',
    importe: 98765.43,
  });
  poner('articulos', 8, {
    nombre: 'Oxicloruro de cobre 50 % polvo mojable',
    tipo: 'fitosanitario',
    unidad: 'kg',
    minimo: 5,
    caducidad: dia(10),
    ubicacion: 'Caseta',
    n_registro: 'ES-00123',
    materia_activa: 'Cobre',
    plazo_dias: 15,
  });
  poner('maquinas', 9, { nombre: texto, tipo: 'tractor', matricula: '', horas_iniciales: 1234.5 });
  poner('mantenimientos', 10, {
    maquina_id: id(9),
    nombre: texto,
    cada_meses: 6,
    cada_horas: 100,
    ultima_fecha: dia(-300),
    ultimas_horas: 1000,
  });
  poner('tratamientos', 11, {
    fecha: dia(),
    hora: '09:30',
    zona_id: ZONA,
    superficie_ha: 0.5,
    cultivo: 'Nogal',
    codigo_eppo: 'IUGRE',
    bbch: '61',
    plaga: 'Bacteriosis del nogal',
    articulo_id: id(8),
    producto: 'Oxicloruro de cobre 50 %',
    n_registro: 'ES-00123',
    dosis: 2,
    dosis_unidad: 'kg/ha',
    cantidad: 1,
    caldo_l: 200,
    aplicador: 'Ana Pérez',
    carne: '123',
    equipo: 'Mochila',
    plazo_dias: 15,
    eficacia: null,
    confirmado_en: new Date().toISOString(),
    rectifica_id: null,
    motivo: '',
    anula: false,
  });
  poner('podas', 12, {
    zona_id: ZONA,
    nombre: 'Poda del nogal',
    mes_inicio: 11,
    mes_fin: 1,
    evita_heladas: true,
  });
}

const PANTALLAS = `
  mas agua agua?ver=pozo agua?ver=contador luz lluvia cuentas cosecha inventario inventario/${id(8)}
  maquinas maquinas/${id(9)} cuaderno cuaderno/nuevo cuaderno/${id(11)} poda comparar exportar
  ajustes ficha/riego ficha/riego/${id(5)} ficha/pozo ficha/contador ficha/movimiento ficha/cosecha
  ficha/lluvia ficha/articulo ficha/stock?articulo_id=${id(8)} ficha/maquina
  ficha/mantenimiento?maquina_id=${id(9)} ficha/poda labores/nueva?tipo=riego tareas tareas/nueva
  tiempo tiempo/avisos plano/contorno zonas/${ZONA} cuenta ayuda ?inicio`
  .trim()
  .split(/\s+/);

test('ninguna pantalla se sale del ancho ni tiene fallos de accesibilidad', async () => {
  sembrar();
  const { p, errores } = await movil('ana@prueba.test');
  await p.setViewportSize({ width: 360, height: 740 });
  await p.emulateMedia({ reducedMotion: 'reduce' });
  const base = p.url().replace(/\/[^/]*$/, '/');
  const contexto = p.context();
  const fallos = [];
  // Cuatro a la vez, cada una en su pestaña.
  const cola = [...PANTALLAS];
  await Promise.all(
    [...Array(4)].map(async () => {
      const q = await contexto.newPage();
      q.on('pageerror', (e) => errores.push(e.message));
      await q.setViewportSize({ width: 360, height: 740 });
      await q.emulateMedia({ reducedMotion: 'reduce' });
      for (let ruta = cola.shift(); ruta; ruta = cola.shift()) {
        await q.goto(base + ruta);
        await q.getByRole('heading', { level: 1 }).waitFor();
        await q.waitForTimeout(500);
        // El permiso para editar llega un poco después y los campos cambian de color al activarse.
        await q.waitForFunction(
          () =>
            !document.querySelector('form :is(input, select, textarea):disabled') &&
            !document.getAnimations().some((a) => a.playState === 'running'),
        );
        const sobra = await q.evaluate(
          () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
        );
        if (sobra > 0) fallos.push(`${ruta}: se sale ${sobra} px`);
        await q.evaluate(AXE);
        const { violations } = await q.evaluate(() =>
          globalThis.axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21aa'] }),
        );
        for (const v of violations)
          fallos.push(`${ruta}: ${v.id} en ${v.nodes.map((n) => n.target.join(' ')).slice(0, 3)}`);
        if (process.env.CAPTURAS)
          await q.screenshot({
            path: `${process.env.CAPTURAS}/a-${ruta.replace(/[^a-z]+/g, '-')}.png`,
          });
      }
    }),
  );
  assert.deepEqual(fallos, []);
  assert.deepEqual(errores, []);
});
