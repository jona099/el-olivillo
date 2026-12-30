import { Dexie, type Table } from 'dexie';
import type { MultiPolygon, Polygon } from 'geojson';
import type { Prevision, Umbrales } from '../../../supabase/functions/_shared/tiempo';

export interface Registro {
  id: string;
  parcela_id: string;
  creado_en: string;
  borrado_en: string | null;
  /** Los pone el servidor; faltan mientras el registro no se ha sincronizado. */
  creado_por?: string | null;
  modificado_en?: string;
}

export const TIPOS_LABOR = [
  'riego',
  'abono',
  'tratamiento',
  'cosecha',
  'gasto',
  'tractor',
  'otra',
] as const;
export type TipoLabor = (typeof TIPOS_LABOR)[number];

export interface Labor extends Registro {
  tipo: TipoLabor;
  /** AAAA-MM-DD */
  fecha: string;
  nota: string;
  zona_id?: string | null;
  /** Solo en las de tractor. */
  apero?: Apero | null;
  duracion_min?: number | null;
  coste?: number | null;
  /** HH:MM en que empezó. */
  hora?: string | null;
  /** Solo en los riegos. */
  agua_m3?: number | null;
  maquina_id?: string | null;
}

export const APEROS = ['arado', 'rotavator', 'fumigadora', 'desbrozadora', 'otro'] as const;
export type Apero = (typeof APEROS)[number];

export const UNIDADES = ['dias', 'semanas', 'meses', 'anos'] as const;
export type Unidad = (typeof UNIDADES)[number];

export interface Tarea extends Registro {
  titulo: string;
  /** Si tiene tipo, al completarla se apunta una labor de ese tipo. */
  tipo: TipoLabor | null;
  zona_id: string | null;
  /** Próxima vez que toca. */
  fecha: string;
  /** Primera vez, desde la que se cuentan las repeticiones. */
  inicio: string;
  repetir_cada: number | null;
  repetir_unidad: Unidad | null;
  repetir_desde: 'prevista' | 'hecha';
  nota: string;
  /** Solo en las que no se repiten. */
  hecha_en: string | null;
}

export interface TareaHecha extends Registro {
  tarea_id: string;
  prevista: string;
  fecha: string;
  labor_id: string | null;
}

/** Una por parcela, con su mismo id. */
export type AvisosConfig = Registro & Umbrales;

/** Última previsión descargada y el punto para el que se pidió. */
export interface PrevisionGuardada {
  clave: 'prevision';
  recibido: number;
  lat: number;
  lon: number;
  datos: Prevision;
}

export interface Ajustes extends Registro {
  /** Lo que gasta de la red, no lo que da en el eje. */
  bomba_kw: number;
  caudal_m3h: number | null;
  anillos_aviso: number | null;
  campana_mes: number;
}

export interface LecturaPozo extends Registro {
  fecha: string;
  /** Anillos de cemento a la vista: cuantos más, menos agua. */
  anillos: number;
  nota: string;
}

export interface LecturaContador extends Registro {
  fecha: string;
  lectura_m3: number;
  nota: string;
}

export interface Tramo {
  desde: string;
  hasta: string;
}

export interface RiegoProgramado extends Registro {
  zona_id: string | null;
  /** 1 es lunes y 7, domingo. */
  dias: number[];
  tramos: Tramo[];
  desde: string | null;
  hasta: string | null;
  activo: boolean;
  nota: string;
}

export interface Movimiento extends Registro {
  tipo: 'gasto' | 'ingreso';
  fecha: string;
  importe: number;
  categoria: string;
  zona_id: string | null;
  concepto: string;
}

export interface Cosecha extends Registro {
  fecha: string;
  zona_id: string | null;
  producto: string;
  kilos: number;
  rendimiento: number | null;
  destino: string;
  importe: number | null;
  nota: string;
}

export interface Lluvia extends Registro {
  fecha: string;
  mm: number;
  nota: string;
}

export interface Articulo extends Registro {
  nombre: string;
  tipo: 'herramienta' | 'fitosanitario' | 'abono' | 'gasoil' | 'repuesto' | 'otro';
  unidad: 'ud' | 'kg' | 'l';
  minimo: number | null;
  caducidad: string | null;
  ubicacion: string;
  n_registro: string;
  materia_activa: string;
  plazo_dias: number | null;
  nota: string;
}

export interface MovimientoStock extends Registro {
  articulo_id: string;
  fecha: string;
  /** Negativa cuando sale. */
  cantidad: number;
  motivo: string;
  tratamiento_id: string | null;
}

export interface Maquina extends Registro {
  nombre: string;
  tipo: string;
  matricula: string;
  horas_iniciales: number;
  nota: string;
}

export interface Mantenimiento extends Registro {
  maquina_id: string;
  nombre: string;
  cada_meses: number | null;
  cada_horas: number | null;
  ultima_fecha: string;
  ultimas_horas: number;
  nota: string;
}

export interface Tratamiento extends Registro {
  fecha: string;
  hora: string | null;
  zona_id: string | null;
  superficie_ha: number;
  cultivo: string;
  codigo_eppo: string;
  bbch: string;
  plaga: string;
  articulo_id: string | null;
  producto: string;
  n_registro: string;
  dosis: number;
  dosis_unidad: string;
  cantidad: number | null;
  caldo_l: number | null;
  aplicador: string;
  carne: string;
  equipo: string;
  plazo_dias: number | null;
  eficacia: 'buena' | 'regular' | 'mala' | null;
  nota: string;
  /** Desde entonces no se cambia: se rectifica con otro. */
  confirmado_en: string | null;
  rectifica_id: string | null;
  motivo: string;
  anula: boolean;
}

export interface Poda extends Registro {
  zona_id: string | null;
  nombre: string;
  mes_inicio: number;
  mes_fin: number;
  evita_heladas: boolean;
  nota: string;
}

/** Precio de cada hora de un día en €/kWh, sin impuestos. */
export interface PreciosDia {
  fecha: string;
  horas: { hora: number; precio: number }[];
}

export type Forma = Polygon | MultiPolygon;

/** Sin referencia es el perímetro real de la finca; con ella, una parcela del Catastro. */
export interface Recinto extends Registro {
  referencia: string | null;
  superficie_m2: number;
  geometria: Forma;
}

export const TIPOS_ZONA = [
  'olivar',
  'frutales',
  'nogales',
  'huerta',
  'vina',
  'cereal',
  'seto',
  'caseta',
  'otra',
] as const;
export type TipoZona = (typeof TIPOS_ZONA)[number];

export interface Zona extends Registro {
  nombre: string;
  tipo: TipoZona;
  superficie_m2: number;
  geometria: Forma;
  cultivo: string;
  variedad: string;
  arboles: number | null;
  marco: string;
  ano_plantacion: number | null;
  nota: string;
}

export interface Foto extends Registro {
  labor_id: string;
}

export interface Parcela {
  id: string;
  nombre: string;
}

export interface Miembro {
  parcela_id: string;
  usuario_id: string;
  rol: 'propietario' | 'colaborador' | 'lectura';
}

export interface Perfil {
  id: string;
  nombre: string;
}

/** Tablas que se editan en el móvil, en el orden en que deben subir (unas dependen de otras). */
export const TABLAS = [
  'avisos_config',
  'ajustes',
  'recintos',
  'zonas',
  'maquinas',
  'mantenimientos',
  'articulos',
  'tareas',
  'labores',
  'fotos',
  'tareas_hechas',
  'pozo_lecturas',
  'contador_lecturas',
  'riegos_programados',
  'movimientos',
  'cosechas',
  'lluvia',
  'tratamientos',
  'stock_movimientos',
  'podas',
] as const;
export type Tabla = (typeof TABLAS)[number];
/** Qué registro guarda cada tabla. */
export interface Filas {
  avisos_config: AvisosConfig;
  ajustes: Ajustes;
  recintos: Recinto;
  zonas: Zona;
  maquinas: Maquina;
  mantenimientos: Mantenimiento;
  articulos: Articulo;
  tareas: Tarea;
  labores: Labor;
  fotos: Foto;
  tareas_hechas: TareaHecha;
  pozo_lecturas: LecturaPozo;
  contador_lecturas: LecturaContador;
  riegos_programados: RiegoProgramado;
  movimientos: Movimiento;
  cosechas: Cosecha;
  lluvia: Lluvia;
  tratamientos: Tratamiento;
  stock_movimientos: MovimientoStock;
  podas: Poda;
}
export type Fila = Filas[Tabla];

/** Tablas que solo se leen; se descargan enteras. */
export const TABLAS_LECTURA = ['parcelas', 'miembros', 'perfiles'] as const;
export type TablaLectura = (typeof TABLAS_LECTURA)[number];

/** Aviso de que un registro tiene cambios sin subir. Los datos se leen de su tabla al enviarlo. */
export interface Pendiente {
  tabla: Tabla;
  id: string;
  /** Cambia en cada edición, para no dar por subido algo editado durante el envío. */
  revision: string;
  desde: number;
  /** El servidor lo ha rechazado: necesita que alguien decida. */
  error?: string;
}

export class BdLocal extends Dexie {
  recintos!: Table<Recinto, string>;
  zonas!: Table<Zona, string>;
  tareas!: Table<Tarea, string>;
  tareas_hechas!: Table<TareaHecha, string>;
  labores!: Table<Labor, string>;
  fotos!: Table<Foto, string>;
  parcelas!: Table<Parcela, string>;
  miembros!: Table<Miembro, [string, string]>;
  perfiles!: Table<Perfil, string>;
  pendientes!: Table<Pendiente, [string, string]>;
  archivos!: Table<{ id: string; blob: Blob }, string>;
  /** Trozos de la ortofoto para ver el plano sin red. Clave: zoom/x/y. */
  teselas!: Table<{ clave: string; blob: Blob }, string>;
  avisos_config!: Table<AvisosConfig, string>;
  tiempo!: Table<PrevisionGuardada, string>;
  ajustes!: Table<Ajustes, string>;
  pozo_lecturas!: Table<LecturaPozo, string>;
  contador_lecturas!: Table<LecturaContador, string>;
  riegos_programados!: Table<RiegoProgramado, string>;
  movimientos!: Table<Movimiento, string>;
  cosechas!: Table<Cosecha, string>;
  lluvia!: Table<Lluvia, string>;
  articulos!: Table<Articulo, string>;
  stock_movimientos!: Table<MovimientoStock, string>;
  maquinas!: Table<Maquina, string>;
  mantenimientos!: Table<Mantenimiento, string>;
  tratamientos!: Table<Tratamiento, string>;
  podas!: Table<Poda, string>;
  /** Precio de la luz ya descargado. */
  precios!: Table<PreciosDia, string>;
  /** Lluvia calculada por Open-Meteo, para los días sin apuntar. */
  lluvia_estimada!: Table<{ fecha: string; mm: number }, string>;
  cursores!: Table<{ tabla: string; hasta: string }, string>;

  constructor(nombre: string) {
    super(nombre);
    this.version(1).stores({
      labores: 'id, fecha',
      fotos: 'id, labor_id',
      parcelas: 'id',
      miembros: '[parcela_id+usuario_id]',
      perfiles: 'id',
      pendientes: '[tabla+id], desde',
      archivos: 'id',
      cursores: 'tabla',
    });
    this.version(2).stores({
      recintos: 'id',
      zonas: 'id',
      labores: 'id, fecha, zona_id',
      teselas: 'clave',
    });
    this.version(3).stores({ tareas: 'id, fecha', tareas_hechas: 'id, tarea_id' });
    this.version(4).stores({ avisos_config: 'id', tiempo: 'clave' });
    this.version(5).stores({
      ajustes: 'id',
      pozo_lecturas: 'id, fecha',
      contador_lecturas: 'id, fecha',
      riegos_programados: 'id',
      movimientos: 'id, fecha',
      cosechas: 'id, fecha',
      lluvia: 'id, fecha',
      articulos: 'id',
      stock_movimientos: 'id, articulo_id',
      maquinas: 'id',
      mantenimientos: 'id, maquina_id',
      tratamientos: 'id, fecha',
      podas: 'id',
      precios: 'fecha',
      lluvia_estimada: 'fecha',
    });
  }

  /** Guarda registros y los deja pendientes de subir, todo o nada. */
  async guardar(
    cambios: { tabla: Tabla; fila: Fila }[],
    archivos: { id: string; blob: Blob }[] = [],
  ): Promise<void> {
    await this.transaction(
      'rw',
      [...TABLAS.map((t) => this.table(t)), this.pendientes, this.archivos],
      async () => {
        await this.archivos.bulkPut(archivos);
        for (const { tabla, fila } of cambios) {
          await this.table(tabla).put(fila);
          await this.pendientes.put({
            tabla,
            id: fila.id,
            revision: crypto.randomUUID(),
            desde: Date.now(),
          });
        }
      },
    );
  }
}
