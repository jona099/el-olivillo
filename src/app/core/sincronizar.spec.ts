import { BdLocal, type Labor, type Registro, type Tabla } from './bd-local';
import { Rechazo } from './remoto';
import { descartarRechazados, sincronizar } from './sincronizar';

/** Servidor de mentira con las mismas reglas: la hora la pone él y gana el último que llega. */
class Servidor {
  tablas: Record<Tabla, Map<string, Registro>> = {
    recintos: new Map(),
    zonas: new Map(),
    labores: new Map(),
    fotos: new Map(),
    avisos_config: new Map(),
    tareas: new Map(),
    tareas_hechas: new Map(),
  };
  archivos = new Set<string>();
  reloj = Date.parse('2026-12-30T10:00:00Z');
  antesDeResponder?: () => Promise<void> | void;

  async subirFila(tabla: Tabla, fila: Registro) {
    this.tablas[tabla].set(fila.id, {
      ...fila,
      modificado_en: new Date((this.reloj += 1000)).toISOString(),
    });
    await this.antesDeResponder?.();
  }
  async subirArchivo(ruta: string) {
    this.archivos.add(ruta);
  }
  async bajarCambios(tabla: Tabla, desde: string | null, inicio: number) {
    return [...this.tablas[tabla].values()]
      .filter((f) => !desde || f.modificado_en! > desde)
      .sort((a, b) => a.modificado_en!.localeCompare(b.modificado_en!))
      .slice(inicio, inicio + 500);
  }
  async bajarTodo() {
    return [];
  }
}

const labor = (id: string, nota = ''): Labor => ({
  id,
  parcela_id: 'p',
  tipo: 'riego',
  fecha: '2026-12-30',
  nota,
  creado_en: '2026-12-30T09:00:00Z',
  borrado_en: null,
});

describe('sincronizar', () => {
  let servidor: Servidor;
  let a: BdLocal;
  let b: BdLocal;

  beforeEach(() => {
    servidor = new Servidor();
    a = new BdLocal(crypto.randomUUID());
    b = new BdLocal(crypto.randomUUID());
  });

  const guardar = (bd: BdLocal, fila: Labor) => bd.guardar([{ tabla: 'labores', fila }]);

  it('lleva una labor con foto de un móvil a otro', async () => {
    await a.guardar(
      [
        { tabla: 'fotos', fila: { ...labor('f'), labor_id: 'l' } as never },
        { tabla: 'labores', fila: labor('l', 'hola') },
      ],
      [{ id: 'f', blob: new Blob(['x']) }],
    );
    await sincronizar(a, servidor);
    await sincronizar(b, servidor);
    expect((await b.labores.get('l'))?.nota).toBe('hola');
    expect((await b.fotos.get('f'))?.labor_id).toBe('l');
    expect([...servidor.archivos]).toEqual(['p/f.jpg']);
    expect(await a.pendientes.count()).toBe(0);
  });

  it('si se pierde la respuesta, reintenta sin duplicar', async () => {
    await guardar(a, labor('l'));
    servidor.antesDeResponder = () => {
      throw new Error('sin red');
    };
    await expect(sincronizar(a, servidor)).rejects.toThrow('sin red');
    expect(await a.pendientes.count()).toBe(1);
    servidor.antesDeResponder = undefined;
    await sincronizar(a, servidor);
    expect(servidor.tablas.labores.size).toBe(1);
    expect(await a.pendientes.count()).toBe(0);
  });

  it('no pierde lo editado mientras se estaba enviando', async () => {
    await guardar(a, labor('l', 'v1'));
    servidor.antesDeResponder = async () => {
      servidor.antesDeResponder = undefined;
      await guardar(a, labor('l', 'v2'));
    };
    await sincronizar(a, servidor);
    expect((await a.labores.get('l'))?.nota).toBe('v2');
    await sincronizar(a, servidor);
    expect((servidor.tablas.labores.get('l') as Labor).nota).toBe('v2');
  });

  it('gana el último cambio que llega y los dos móviles acaban igual', async () => {
    await guardar(a, labor('l', 'inicial'));
    await sincronizar(a, servidor);
    await sincronizar(b, servidor);
    await guardar(a, labor('l', 'de a'));
    await guardar(b, labor('l', 'de b'));
    await sincronizar(a, servidor);
    await sincronizar(b, servidor);
    await sincronizar(a, servidor);
    expect((await a.labores.get('l'))?.nota).toBe('de b');
    expect((await b.labores.get('l'))?.nota).toBe('de b');
  });

  it('un rechazo no bloquea al resto y se puede descartar', async () => {
    await guardar(a, labor('l', 'buena'));
    await sincronizar(a, servidor);
    await guardar(a, labor('l', 'mala'));
    await guardar(a, labor('m'));
    const subir = servidor.subirFila.bind(servidor);
    servidor.subirFila = async (tabla, fila) => {
      if ((fila as Labor).nota === 'mala') throw new Rechazo('no');
      return subir(tabla, fila);
    };
    await sincronizar(a, servidor);
    expect(servidor.tablas.labores.has('m')).toBe(true);
    expect((await a.pendientes.toArray()).map((p) => p.error)).toEqual(['no']);
    expect((await a.labores.get('l'))?.nota).toBe('mala');

    await descartarRechazados(a);
    await sincronizar(a, servidor);
    expect((await a.labores.get('l'))?.nota).toBe('buena');
    expect(await a.pendientes.count()).toBe(0);
  });

  it('descarga todas las páginas', async () => {
    for (let i = 0; i < 1203; i++) await servidor.subirFila('labores', labor(`l${i}`));
    await sincronizar(b, servidor);
    expect(await b.labores.count()).toBe(1203);
  });
});
