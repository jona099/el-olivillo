import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Interfaz } from './interfaz';
import { profundidad } from './transiciones';

describe('Interfaz', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('un mensaje nuevo sustituye al anterior y dura su propio tiempo', () => {
    const ui = new Interfaz();
    ui.exito('Uno');
    vi.advanceTimersByTime(3000);
    ui.exito('Dos', { texto: 'Deshacer', hacer: () => undefined });
    vi.advanceTimersByTime(7000);
    expect(ui.mensaje()?.texto).toBe('Dos');
    vi.advanceTimersByTime(1500);
    expect(ui.mensaje()).toBeNull();
  });

  it('una pregunta nueva contesta que no a la que estaba abierta', async () => {
    const ui = new Interfaz();
    const primera = ui.confirmar({ titulo: '1', texto: '', aceptar: 'Sí' });
    const segunda = ui.confirmar({ titulo: '2', texto: '', aceptar: 'Sí' });
    ui.contestar(true);
    expect([await primera, await segunda]).toEqual([false, true]);
    expect(ui.pregunta()).toBeNull();
  });

  it('la espera corta no se enseña y la larga se quita aunque falle', async () => {
    const ui = new Interfaz();
    let fallar!: (e: Error) => void;
    const trabajo = ui.esperar('Cerrando…', new Promise((_, no) => (fallar = no)));
    vi.advanceTimersByTime(100);
    expect(ui.espera()).toBeNull();
    vi.advanceTimersByTime(300);
    expect(ui.espera()).toBe('Cerrando…');
    fallar(new Error('x'));
    await expect(trabajo).rejects.toThrow('x');
    expect(ui.espera()).toBeNull();
  });
});

it('las secciones quedan por debajo de las fichas y estas de los formularios', () => {
  expect(['', 'tareas', 'zonas/1', 'labores/nueva'].map(profundidad)).toEqual([0, 0, 1, 2]);
});
