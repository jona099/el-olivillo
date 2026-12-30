import { CATEGORIAS } from '../calculos/cuentas';
import { AJUSTES_INICIALES } from '../core/ajustes';
import type { BdLocal, Fila, Tabla } from '../core/bd-local';
import { fechaCorta, hoy } from '../core/fechas';
import { numero } from '../core/formato';
import { idFijo } from '../core/id-fijo';
import type { Campo, Valores } from './campos';

export interface Ficha {
  tabla: Tabla;
  /** Título al crear y al abrir. */
  nueva: string;
  titulo: string;
  /** Lo que se pregunta al borrar; sin él no se puede borrar. */
  borrar?: string;
  /** Datos que llegan en la dirección y no se enseñan. */
  ocultos?: string[];
  campos: Campo[];
  volver: (v: Valores) => string;
  /** Identificador al crear, cuando solo puede haber uno de cada. */
  id?: (v: Valores, parcela: string) => string | Promise<string>;
  /** De la fila guardada a lo que se enseña, y al revés. */
  abrir?: (fila: Valores) => Valores;
  guardar?: (v: Valores) => Valores;
  /** Pregunta antes de guardar algo raro. */
  duda?: (bd: BdLocal, v: Valores, id: string | undefined) => Promise<string | null>;
  /** Otros registros que se crean a la vez. */
  ademas?: (v: Valores, fila: Fila) => { tabla: Tabla; fila: Fila }[];
}

const opciones = (o: Record<string, string>) =>
  Object.entries(o).map(([valor, nombre]) => ({ valor, nombre }));

const FECHA: Campo = { clave: 'fecha', etiqueta: 'Fecha', tipo: 'fecha', obligatorio: true };
const NOTA: Campo = { clave: 'nota', etiqueta: 'Nota', tipo: 'nota' };
const ZONA: Campo = { clave: 'zona_id', etiqueta: 'Zona', tipo: 'zona' };

export const TIPOS_ARTICULO = {
  herramienta: 'Herramienta',
  fitosanitario: 'Fitosanitario',
  abono: 'Abono',
  gasoil: 'Gasoil y aceites',
  repuesto: 'Repuesto',
  otro: 'Otro',
};
export const TIPOS_MAQUINA: Record<string, string> = {
  tractor: 'Tractor',
  apero: 'Apero',
  fumigadora: 'Fumigadora',
  bomba: 'Bomba',
  motosierra: 'Motosierra',
  otra: 'Otra',
};

const esFito = (v: Valores) => v['tipo'] === 'fitosanitario';

/** Los formularios sencillos de la app. Los campos con fecha de hoy se rellenan al abrirlos. */
export const FICHAS: Record<string, Ficha> = {
  pozo: {
    tabla: 'pozo_lecturas',
    nueva: 'Nivel del pozo',
    titulo: 'Nivel del pozo',
    borrar: '¿Borrar esta medida del pozo?',
    volver: () => '/agua?ver=pozo',
    campos: [
      FECHA,
      {
        clave: 'anillos',
        etiqueta: 'Anillos a la vista',
        tipo: 'numero',
        obligatorio: true,
        max: 100,
        ayuda: 'Los de cemento que quedan por encima del agua. Vale medio: 4,5',
      },
      NOTA,
    ],
  },
  contador: {
    tabla: 'contador_lecturas',
    nueva: 'Lectura del contador',
    titulo: 'Lectura del contador',
    borrar: '¿Borrar esta lectura del contador?',
    volver: () => '/agua?ver=contador',
    campos: [
      FECHA,
      {
        clave: 'lectura_m3',
        etiqueta: 'Lectura',
        tipo: 'numero',
        obligatorio: true,
        max: 999_999_999,
        sufijo: 'm³',
      },
      NOTA,
    ],
    duda: async (bd, v, id) => {
      const anterior = (await bd.contador_lecturas.toArray())
        .filter((l) => !l.borrado_en && l.id !== id && l.fecha < v['fecha']!)
        .sort((a, b) => b.fecha.localeCompare(a.fecha))[0];
      return anterior && Number(v['lectura_m3']) < anterior.lectura_m3
        ? `El ${fechaCorta(anterior.fecha)} marcaba ${numero(anterior.lectura_m3, 3)} m³, más que ahora.`
        : null;
    },
  },
  riego: {
    tabla: 'riegos_programados',
    nueva: 'Programar riego',
    titulo: 'Riego programado',
    borrar: '¿Borrar este riego programado?',
    volver: () => '/agua',
    campos: [
      ZONA,
      { clave: 'dias', etiqueta: 'Días', tipo: 'dias' },
      {
        clave: 'tramos',
        etiqueta: 'Horas',
        tipo: 'tramos',
        inicial: [{ desde: '', hasta: '' }],
      },
      {
        clave: 'desde',
        etiqueta: 'Desde el día',
        tipo: 'fecha',
        ayuda: 'Déjalo vacío para empezar ya',
      },
      {
        clave: 'hasta',
        etiqueta: 'Hasta el día',
        tipo: 'fecha',
        ayuda: 'Déjalo vacío si no tiene fin',
      },
      { clave: 'activo', etiqueta: 'En marcha', tipo: 'si', inicial: true },
      NOTA,
    ],
  },
  movimiento: {
    tabla: 'movimientos',
    nueva: 'Gasto o ingreso',
    titulo: 'Gasto o ingreso',
    borrar: '¿Borrar este apunte?',
    volver: () => '/cuentas',
    campos: [
      {
        clave: 'tipo',
        etiqueta: 'Qué es',
        tipo: 'opciones',
        obligatorio: true,
        inicial: 'gasto',
        opciones: opciones({ gasto: 'Gasto', ingreso: 'Ingreso' }),
      },
      {
        clave: 'importe',
        etiqueta: 'Importe',
        tipo: 'numero',
        obligatorio: true,
        min: 0.01,
        sufijo: '€',
      },
      {
        clave: 'categoria',
        etiqueta: 'Categoría',
        tipo: 'opciones',
        obligatorio: true,
        opciones: opciones(CATEGORIAS),
      },
      FECHA,
      ZONA,
      {
        clave: 'concepto',
        etiqueta: 'Concepto',
        tipo: 'texto',
        ayuda: 'El coste de las labores y lo cobrado en Cosecha ya se suman solos',
      },
    ],
  },
  cosecha: {
    tabla: 'cosechas',
    nueva: 'Apuntar cosecha',
    titulo: 'Cosecha',
    borrar: '¿Borrar esta cosecha?',
    volver: () => '/cosecha',
    campos: [
      {
        clave: 'producto',
        etiqueta: 'Producto',
        tipo: 'texto',
        obligatorio: true,
        max: 100,
        ayuda: 'Por ejemplo, nueces o aceituna',
      },
      {
        clave: 'kilos',
        etiqueta: 'Cantidad',
        tipo: 'numero',
        obligatorio: true,
        min: 0.01,
        sufijo: 'kg',
      },
      ZONA,
      FECHA,
      {
        clave: 'rendimiento',
        etiqueta: 'Rendimiento graso',
        tipo: 'numero',
        max: 100,
        sufijo: '%',
        si: (v) => /aceituna|oliva/i.test(String(v['producto'])),
      },
      { clave: 'destino', etiqueta: 'Destino', tipo: 'texto', ayuda: 'Casa, cooperativa, venta…' },
      {
        clave: 'importe',
        etiqueta: 'Cobrado',
        tipo: 'numero',
        sufijo: '€',
        ayuda: 'Se suma solo a las cuentas',
      },
      NOTA,
    ],
  },
  lluvia: {
    tabla: 'lluvia',
    nueva: 'Lluvia de un día',
    titulo: 'Lluvia de un día',
    borrar: '¿Borrar la lluvia de este día?',
    volver: () => '/lluvia',
    // Una por día, aunque la apunten los dos a la vez.
    id: (v, parcela) => idFijo(`lluvia/${parcela}/${v['fecha']}`),
    campos: [
      { ...FECHA, fijo: true },
      {
        clave: 'mm',
        etiqueta: 'Cantidad',
        tipo: 'numero',
        obligatorio: true,
        max: 1000,
        sufijo: 'mm',
        ayuda: 'Un milímetro es un litro por metro cuadrado',
      },
      NOTA,
    ],
  },
  articulo: {
    tabla: 'articulos',
    nueva: 'Artículo nuevo',
    titulo: 'Artículo',
    borrar: '¿Borrar este artículo?',
    volver: () => '/inventario',
    campos: [
      { clave: 'nombre', etiqueta: 'Nombre', tipo: 'texto', obligatorio: true },
      {
        clave: 'tipo',
        etiqueta: 'Tipo',
        tipo: 'opciones',
        obligatorio: true,
        opciones: opciones(TIPOS_ARTICULO),
      },
      {
        clave: 'unidad',
        etiqueta: 'Se cuenta en',
        tipo: 'opciones',
        obligatorio: true,
        inicial: 'ud',
        opciones: opciones({ ud: 'Unidades', kg: 'Kilos', l: 'Litros' }),
      },
      { clave: 'cantidad', etiqueta: 'Cuánto hay ahora', tipo: 'numero' },
      { clave: 'minimo', etiqueta: 'Avisar si queda menos de', tipo: 'numero' },
      { clave: 'caducidad', etiqueta: 'Caducidad', tipo: 'fecha' },
      {
        clave: 'n_registro',
        etiqueta: 'Nº de registro',
        tipo: 'texto',
        max: 50,
        ayuda: 'Está en la etiqueta',
        si: esFito,
      },
      { clave: 'materia_activa', etiqueta: 'Materia activa', tipo: 'texto', si: esFito },
      {
        clave: 'plazo_dias',
        etiqueta: 'Plazo de seguridad',
        tipo: 'entero',
        max: 1000,
        sufijo: 'días',
        si: esFito,
      },
      { clave: 'ubicacion', etiqueta: 'Dónde está', tipo: 'texto' },
      NOTA,
    ],
    guardar: (v) => Object.fromEntries(Object.entries(v).filter(([k]) => k !== 'cantidad')),
    ademas: (v, fila) =>
      v['cantidad']
        ? [
            {
              tabla: 'stock_movimientos',
              fila: {
                id: crypto.randomUUID(),
                parcela_id: fila.parcela_id,
                creado_en: fila.creado_en,
                borrado_en: null,
                articulo_id: fila.id,
                fecha: hoy(),
                cantidad: Number(v['cantidad']),
                motivo: 'Lo que había',
                tratamiento_id: null,
              },
            },
          ]
        : [],
  },
  stock: {
    tabla: 'stock_movimientos',
    nueva: 'Entrada o salida',
    titulo: 'Entrada o salida',
    borrar: '¿Borrar este movimiento?',
    volver: (v) => `/inventario/${v['articulo_id']}`,
    ocultos: ['articulo_id', 'tratamiento_id'],
    campos: [
      {
        clave: 'sentido',
        etiqueta: 'Qué es',
        tipo: 'opciones',
        obligatorio: true,
        inicial: 'sale',
        opciones: opciones({ entra: 'Entra', sale: 'Sale' }),
      },
      { clave: 'cantidad', etiqueta: 'Cantidad', tipo: 'numero', obligatorio: true, min: 0.001 },
      FECHA,
      { clave: 'motivo', etiqueta: 'Motivo', tipo: 'texto' },
    ],
    abrir: (f) => ({
      ...f,
      sentido: Number(f['cantidad']) > 0 ? 'entra' : 'sale',
      cantidad: Math.abs(Number(f['cantidad'])),
    }),
    guardar: ({ sentido, ...v }) => ({
      ...v,
      cantidad: Number(v['cantidad']) * (sentido === 'entra' ? 1 : -1),
    }),
  },
  maquina: {
    tabla: 'maquinas',
    nueva: 'Máquina nueva',
    titulo: 'Máquina',
    borrar: '¿Borrar esta máquina y sus mantenimientos?',
    volver: () => '/maquinas',
    campos: [
      { clave: 'nombre', etiqueta: 'Nombre', tipo: 'texto', obligatorio: true },
      {
        clave: 'tipo',
        etiqueta: 'Tipo',
        tipo: 'opciones',
        obligatorio: true,
        opciones: opciones(TIPOS_MAQUINA),
      },
      { clave: 'matricula', etiqueta: 'Matrícula o nº de serie', tipo: 'texto', max: 50 },
      {
        clave: 'horas_iniciales',
        etiqueta: 'Horas que tenía al apuntarla',
        tipo: 'numero',
        obligatorio: true,
        inicial: 0,
        sufijo: 'h',
        ayuda: 'Las siguientes se suman solas desde las labores',
      },
      NOTA,
    ],
  },
  mantenimiento: {
    tabla: 'mantenimientos',
    nueva: 'Mantenimiento',
    titulo: 'Mantenimiento',
    borrar: '¿Borrar este mantenimiento?',
    volver: (v) => `/maquinas/${v['maquina_id']}`,
    ocultos: ['maquina_id'],
    campos: [
      {
        clave: 'nombre',
        etiqueta: 'Qué hay que hacer',
        tipo: 'texto',
        obligatorio: true,
        ayuda: 'Por ejemplo, cambiar el aceite',
      },
      { clave: 'cada_meses', etiqueta: 'Cada', tipo: 'entero', min: 1, max: 240, sufijo: 'meses' },
      {
        clave: 'cada_horas',
        etiqueta: 'O cada',
        tipo: 'numero',
        min: 0.1,
        max: 9999,
        sufijo: 'horas',
        ayuda: 'Si pones los dos, avisa con lo que llegue antes',
      },
      { ...FECHA, clave: 'ultima_fecha', etiqueta: 'La última vez' },
      {
        clave: 'ultimas_horas',
        etiqueta: 'Horas que tenía entonces',
        tipo: 'numero',
        obligatorio: true,
        inicial: 0,
        sufijo: 'h',
      },
      NOTA,
    ],
  },
  poda: {
    tabla: 'podas',
    nueva: 'Época de poda',
    titulo: 'Época de poda',
    borrar: '¿Borrar esta época de poda?',
    volver: () => '/poda',
    campos: [
      { clave: 'nombre', etiqueta: 'Qué se poda', tipo: 'texto', obligatorio: true },
      ZONA,
      { clave: 'mes_inicio', etiqueta: 'Desde', tipo: 'mes', obligatorio: true },
      { clave: 'mes_fin', etiqueta: 'Hasta', tipo: 'mes', obligatorio: true },
      { clave: 'evita_heladas', etiqueta: 'Esperar si va a helar', tipo: 'si', inicial: true },
      NOTA,
    ],
  },
  ajustes: {
    tabla: 'ajustes',
    nueva: 'Ajustes de la finca',
    titulo: 'Ajustes de la finca',
    volver: () => '/mas',
    id: (_, parcela) => parcela,
    campos: [
      {
        clave: 'bomba_kw',
        etiqueta: 'Consumo de la bomba',
        tipo: 'numero',
        obligatorio: true,
        min: 0.01,
        max: 100,
        inicial: AJUSTES_INICIALES.bomba_kw,
        sufijo: 'kW',
        ayuda: 'Una de 1 CV gasta 0,98 kW, más o menos. Mejor el dato de su placa',
      },
      {
        clave: 'caudal_m3h',
        etiqueta: 'Agua que saca la bomba',
        tipo: 'numero',
        min: 0.001,
        max: 9999,
        sufijo: 'm³/h',
        ayuda: 'Resta dos lecturas del contador con una hora de riego en medio',
      },
      {
        clave: 'anillos_aviso',
        etiqueta: 'Pozo bajo a partir de',
        tipo: 'numero',
        max: 100,
        sufijo: 'anillos',
        ayuda: 'Los que se ven por encima del agua',
      },
      {
        clave: 'campana_mes',
        etiqueta: 'La campaña empieza en',
        tipo: 'mes',
        obligatorio: true,
        inicial: AJUSTES_INICIALES.campana_mes,
      },
    ],
  },
};
