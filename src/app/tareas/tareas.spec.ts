import { BdLocal, type Tarea } from '../core/bd-local';
import { siguiente, sumar, textoRepeticion } from '../core/fechas';
import { completar } from './completar';

const tarea = (cambios: Partial<Tarea> = {}): Tarea => ({
  id: 't',
  parcela_id: 'p',
  titulo: 'Desbrozar',
  tipo: null,
  zona_id: null,
  fecha: '2027-01-15',
  inicio: '2027-01-15',
  repetir_cada: 3,
  repetir_unidad: 'meses',
  repetir_desde: 'prevista',
  nota: '',
  hecha_en: null,
  creado_en: '2026-12-30T10:00:00Z',
  borrado_en: null,
  ...cambios,
});

describe('repetición de tareas', () => {
  it('suma días, semanas, meses y años', () => {
    expect(sumar('2026-12-30', 3, 'dias')).toBe('2027-01-02');
    expect(sumar('2027-03-25', 1, 'semanas')).toBe('2027-04-01');
    expect(sumar('2027-01-31', 1, 'meses')).toBe('2027-02-28');
    expect(sumar('2028-02-29', 1, 'anos')).toBe('2029-02-28');
  });

  it('desde la fecha prevista mantiene el calendario aunque se haga antes o después', () => {
    expect(siguiente(tarea(), '2027-01-10')).toBe('2027-04-15');
    expect(siguiente(tarea(), '2027-01-28')).toBe('2027-04-15');
  });

  it('salta las veces perdidas si va con mucho retraso', () => {
    expect(siguiente(tarea(), '2027-08-01')).toBe('2027-10-15');
  });

  it('no pierde el día 31 al pasar por febrero', () => {
    const t = tarea({ inicio: '2027-01-31', fecha: '2027-02-28', repetir_cada: 1 });
    expect(siguiente(t, '2027-02-28')).toBe('2027-03-31');
  });

  it('desde que se hace cuenta desde ese día', () => {
    expect(siguiente(tarea({ repetir_desde: 'hecha' }), '2027-02-03')).toBe('2027-05-03');
  });

  it('describe la repetición', () => {
    expect(textoRepeticion(tarea())).toBe('cada 3 meses');
    expect(textoRepeticion(tarea({ repetir_cada: 1, repetir_unidad: 'anos' }))).toBe('cada año');
  });
});

describe('completar', () => {
  let bd: BdLocal;
  beforeEach(() => (bd = new BdLocal(crypto.randomUUID())));

  it('programa la siguiente, apunta la labor y se puede deshacer', async () => {
    const t = tarea({ tipo: 'tractor', zona_id: 'z' });
    await bd.guardar([{ tabla: 'tareas', fila: t }]);
    const { proxima, deshacer } = await completar(bd, t, '2027-01-16');
    expect(proxima).toBe('2027-04-15');
    expect((await bd.tareas.get('t'))?.fecha).toBe('2027-04-15');
    const [labor] = await bd.labores.toArray();
    expect(labor).toMatchObject({
      tipo: 'tractor',
      zona_id: 'z',
      fecha: '2027-01-16',
      nota: 'Desbrozar',
    });
    expect((await bd.tareas_hechas.toArray())[0].labor_id).toBe(labor.id);

    await deshacer();
    expect((await bd.tareas.get('t'))?.fecha).toBe('2027-01-15');
    expect((await bd.labores.get(labor.id))?.borrado_en).toBeTruthy();
    expect((await bd.tareas_hechas.toArray())[0].borrado_en).toBeTruthy();
  });

  it('la que no se repite queda hecha y sin labor si no tiene tipo', async () => {
    const t = tarea({ repetir_cada: null, repetir_unidad: null });
    expect((await completar(bd, t, '2027-01-15')).proxima).toBeNull();
    expect((await bd.tareas.get('t'))?.hecha_en).toBe('2027-01-15');
    expect(await bd.labores.count()).toBe(0);
  });

  it('dos móviles que completan la misma vez generan los mismos registros', async () => {
    const otra = new BdLocal(crypto.randomUUID());
    const t = tarea({ tipo: 'riego' });
    await completar(bd, t, '2027-01-15');
    await completar(otra, t, '2027-01-16');
    expect(await otra.labores.toCollection().primaryKeys()).toEqual(
      await bd.labores.toCollection().primaryKeys(),
    );
    expect(await otra.tareas_hechas.toCollection().primaryKeys()).toEqual(
      await bd.tareas_hechas.toCollection().primaryKeys(),
    );
  });
});
