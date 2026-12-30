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
  'recintos',
  'zonas',
  'tareas',
  'labores',
  'fotos',
  'tareas_hechas',
] as const;
export type Tabla = (typeof TABLAS)[number];
export type Fila = Recinto | Zona | Tarea | Labor | Foto | TareaHecha | AvisosConfig;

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
