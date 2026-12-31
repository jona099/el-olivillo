import { CATEGORIAS } from '../calculos/cuentas';
import { AJUSTES_INICIALES } from '../core/ajustes';
import type { BdLocal, Fila, Tabla } from '../core/bd-local';
import { fechaCorta, hoy } from '../core/fechas';
import { numero } from '../core/formato';
import { idFijo } from '../core/id-fijo';
import type { Opcion } from '../ui/opciones';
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

const opciones = (o: Record<string, string>, iconos: Record<string, string> = {}): Opcion[] =>
  Object.entries(o).map(([valor, nombre]) => ({ valor, nombre, icono: iconos[valor] }));

const FECHA: Campo = {
  clave: 'fecha',
  etiqueta: 'Fecha',
  tipo: 'fecha',
  obligatorio: true,
  atajos: true,
};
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

const ICONOS_ARTICULO = {
  herramienta: 'herramienta',
  fitosanitario: 'tratamiento',
  abono: 'abono',
  gasoil: 'gasoil',
  repuesto: 'mantenimiento',
  otro: 'inventario',
};
const ICONOS_MAQUINA = {
  tractor: 'tractor',
  apero: 'arado',
  fumigadora: 'tratamiento',
  bomba: 'bomba',
  motosierra: 'sierra',
  otra: 'motor',
};
const ICONOS_CATEGORIA = {
  gasoil: 'gasoil',
  abono: 'abono',
  fitosanitarios: 'tratamiento',
  agua: 'riego',
  luz: 'luz',
  maquinaria: 'tractor',
  jornales: 'socios',
  plantas: 'planta',
  impuestos: 'impuestos',
  venta: 'venta',
  subvencion: 'subvencion',
  otra: 'etiqueta',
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
        icono: 'pozo',
        ejemplo: '4,5',
        etiqueta: 'Anillos a la vista',
        tipo: 'numero',
        obligatorio: true,
        max: 100,
        ayuda: 'Cuenta los de cemento que quedan por encima del agua. Vale medio anillo',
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
        icono: 'contador',
        ayuda: 'El número que marca ahora. Lo gastado se calcula solo',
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
      { clave: 'dias', etiqueta: 'Días', tipo: 'dias', bloque: 'Cuándo se riega' },
      {
        clave: 'tramos',
        etiqueta: 'Horas',
        tipo: 'tramos',
        inicial: [{ desde: '', hasta: '' }],
      },
      {
        clave: 'desde',
        bloque: 'Entre qué fechas',
        medio: true,
        etiqueta: 'Desde el día',
        tipo: 'fecha',
        ayuda: 'Vacío: desde ya',
      },
      {
        clave: 'hasta',
        medio: true,
        etiqueta: 'Hasta el día',
        tipo: 'fecha',
        ayuda: 'Vacío: sin fin',
      },
      {
        clave: 'activo',
        etiqueta: 'En marcha',
        tipo: 'si',
        inicial: true,
        ayuda: 'Apágalo para pararlo una temporada sin borrarlo',
      },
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
        opciones: opciones(
          { gasto: 'Gasto', ingreso: 'Ingreso' },
          { gasto: 'gasto', ingreso: 'ingreso' },
        ),
      },
      {
        clave: 'importe',
        icono: 'cuentas',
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
        opciones: opciones(CATEGORIAS, ICONOS_CATEGORIA),
      },
      { ...FECHA, bloque: 'Cuándo y para qué' },
      ZONA,
      {
        clave: 'concepto',
        icono: 'nota',
        ejemplo: 'Seguro del tractor',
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
        icono: 'cosecha',
        ejemplo: 'Nueces, aceituna…',
        etiqueta: 'Producto',
        tipo: 'texto',
        obligatorio: true,
        max: 100,
      },
      {
        clave: 'kilos',
        icono: 'peso',
        etiqueta: 'Cantidad',
        tipo: 'numero',
        obligatorio: true,
        min: 0.01,
        sufijo: 'kg',
      },
      {
        clave: 'rendimiento',
        icono: 'porcentaje',
        etiqueta: 'Rendimiento graso',
        tipo: 'numero',
        max: 100,
        sufijo: '%',
        si: (v) => /aceituna|oliva/i.test(String(v['producto'])),
      },
      { ...ZONA, bloque: 'Dónde y cuándo' },
      FECHA,
      {
        clave: 'destino',
        etiqueta: 'Destino',
        tipo: 'texto',
        icono: 'venta',
        ejemplo: 'Casa, cooperativa, venta…',
        bloque: 'Qué se ha hecho con ella',
      },
      {
        clave: 'importe',
        icono: 'cuentas',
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
        icono: 'lluvia',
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
      {
        clave: 'nombre',
        etiqueta: 'Nombre',
        tipo: 'texto',
        obligatorio: true,
        icono: 'etiqueta',
      },
      {
        clave: 'tipo',
        etiqueta: 'Tipo',
        tipo: 'opciones',
        obligatorio: true,
        opciones: opciones(TIPOS_ARTICULO, ICONOS_ARTICULO),
      },
      {
        clave: 'unidad',
        bloque: 'Cuánto hay',
        etiqueta: 'Se cuenta en',
        tipo: 'opciones',
        obligatorio: true,
        inicial: 'ud',
        opciones: opciones({ ud: 'Unidades', kg: 'Kilos', l: 'Litros' }),
      },
      { clave: 'cantidad', etiqueta: 'Cuánto hay ahora', tipo: 'numero', icono: 'inventario' },
      {
        clave: 'minimo',
        etiqueta: 'Avisar si queda menos de',
        tipo: 'numero',
        icono: 'aviso',
        ayuda: 'Vacío: no avisa',
      },
      {
        clave: 'n_registro',
        bloque: 'De la etiqueta',
        icono: 'registro',
        ejemplo: 'ES-00000',
        etiqueta: 'Nº de registro',
        tipo: 'texto',
        max: 50,
        ayuda: 'Se copia solo al apuntar un tratamiento',
        si: esFito,
      },
      {
        clave: 'materia_activa',
        etiqueta: 'Materia activa',
        tipo: 'texto',
        icono: 'frasco',
        si: esFito,
      },
      {
        clave: 'plazo_dias',
        etiqueta: 'Plazo de seguridad',
        tipo: 'entero',
        icono: 'reloj',
        max: 1000,
        sufijo: 'días',
        ayuda: 'Los que hay que esperar para recoger',
        si: esFito,
      },
      { clave: 'caducidad', etiqueta: 'Caducidad', tipo: 'fecha', bloque: 'Otros datos' },
      {
        clave: 'ubicacion',
        etiqueta: 'Dónde está',
        tipo: 'texto',
        icono: 'sitio',
        ejemplo: 'Caseta, estante de arriba',
      },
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
        opciones: opciones({ entra: 'Entra', sale: 'Sale' }, { entra: 'anadir', sale: 'quitar' }),
      },
      {
        clave: 'cantidad',
        etiqueta: 'Cantidad',
        tipo: 'numero',
        icono: 'inventario',
        obligatorio: true,
        min: 0.001,
      },
      FECHA,
      {
        clave: 'motivo',
        etiqueta: 'Motivo',
        tipo: 'texto',
        icono: 'nota',
        ejemplo: 'Compra, gasto en el olivar…',
      },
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
      {
        clave: 'nombre',
        etiqueta: 'Nombre',
        tipo: 'texto',
        obligatorio: true,
        icono: 'etiqueta',
      },
      {
        clave: 'tipo',
        etiqueta: 'Tipo',
        tipo: 'opciones',
        obligatorio: true,
        opciones: opciones(TIPOS_MAQUINA, ICONOS_MAQUINA),
      },
      {
        clave: 'matricula',
        etiqueta: 'Matrícula o nº de serie',
        tipo: 'texto',
        max: 50,
        icono: 'registro',
        bloque: 'Datos de la máquina',
      },
      {
        clave: 'horas_iniciales',
        icono: 'reloj',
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
        icono: 'mantenimiento',
        ejemplo: 'Cambiar el aceite',
      },
      {
        clave: 'cada_meses',
        etiqueta: 'Cada',
        tipo: 'entero',
        min: 1,
        max: 240,
        sufijo: 'meses',
        bloque: 'Cada cuánto toca',
      },
      {
        clave: 'cada_horas',
        etiqueta: 'O cada',
        tipo: 'numero',
        min: 0.1,
        max: 9999,
        sufijo: 'horas',
        ayuda: 'Si pones los dos, avisa con lo que llegue antes',
      },
      { ...FECHA, clave: 'ultima_fecha', etiqueta: 'La última vez', bloque: 'Cuándo se hizo' },
      {
        clave: 'ultimas_horas',
        icono: 'reloj',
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
      {
        clave: 'nombre',
        etiqueta: 'Qué se poda',
        tipo: 'texto',
        obligatorio: true,
        icono: 'poda',
        ejemplo: 'Poda del olivo',
      },
      ZONA,
      {
        clave: 'mes_inicio',
        etiqueta: 'Desde',
        tipo: 'mes',
        obligatorio: true,
        medio: true,
        bloque: 'Época buena',
      },
      { clave: 'mes_fin', etiqueta: 'Hasta', tipo: 'mes', obligatorio: true, medio: true },
      {
        clave: 'evita_heladas',
        etiqueta: 'Esperar si va a helar',
        tipo: 'si',
        inicial: true,
        ayuda: 'En Poda verás un aviso si hay heladas a la vista',
      },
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
        bloque: 'La bomba',
        icono: 'bomba',
        etiqueta: 'Consumo de la bomba',
        tipo: 'numero',
        obligatorio: true,
        min: 0.01,
        max: 100,
        inicial: AJUSTES_INICIALES.bomba_kw,
        sufijo: 'kW',
        ayuda: 'Lo pone en su placa. Una de 1 CV gasta unos 0,98 kW',
      },
      {
        clave: 'caudal_m3h',
        icono: 'riego',
        etiqueta: 'Agua que saca la bomba',
        tipo: 'numero',
        min: 0.001,
        max: 9999,
        sufijo: 'm³/h',
        ayuda: 'Riega una hora justa y resta las dos lecturas del contador',
      },
      {
        clave: 'anillos_aviso',
        bloque: 'El pozo',
        icono: 'pozo',
        etiqueta: 'Pozo bajo a partir de',
        tipo: 'numero',
        max: 100,
        sufijo: 'anillos',
        ayuda: 'Te avisará cuando se vean estos o más por encima del agua',
      },
      {
        clave: 'campana_mes',
        bloque: 'La campaña',
        etiqueta: 'La campaña empieza en',
        tipo: 'mes',
        obligatorio: true,
        inicial: AJUSTES_INICIALES.campana_mes,
        ayuda: 'Las cuentas, la cosecha y las comparaciones van de campaña en campaña',
      },
    ],
  },
};
