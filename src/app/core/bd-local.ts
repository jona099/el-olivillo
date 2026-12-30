import { Dexie, type Table } from 'dexie';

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

/** Tablas que se editan en el móvil, en el orden en que deben subir (las fotos dependen de su labor). */
export const TABLAS = ['labores', 'fotos'] as const;
export type Tabla = (typeof TABLAS)[number];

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
  labores!: Table<Labor, string>;
  fotos!: Table<Foto, string>;
  parcelas!: Table<Parcela, string>;
  miembros!: Table<Miembro, [string, string]>;
  perfiles!: Table<Perfil, string>;
  pendientes!: Table<Pendiente, [string, string]>;
  archivos!: Table<{ id: string; blob: Blob }, string>;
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
  }

  /** Guarda registros y los deja pendientes de subir, todo o nada. */
  async guardar(
    cambios: { tabla: Tabla; fila: Labor | Foto }[],
    archivos: { id: string; blob: Blob }[] = [],
  ): Promise<void> {
    await this.transaction(
      'rw',
      [this.labores, this.fotos, this.pendientes, this.archivos],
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
