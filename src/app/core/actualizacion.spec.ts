import { TestBed } from '@angular/core/testing';
import { SwUpdate } from '@angular/service-worker';
import { Subject } from 'rxjs';
import { Actualizacion } from './actualizacion';

describe('Actualizacion', () => {
  const versionUpdates = new Subject<unknown>();
  let a: Actualizacion;

  beforeEach(() => {
    vi.useFakeTimers();
    const sw = { isEnabled: true, versionUpdates, unrecoverable: new Subject() };
    TestBed.configureTestingModule({ providers: [{ provide: SwUpdate, useValue: sw }] });
    a = TestBed.inject(Actualizacion);
    a.vigilar();
  });
  afterEach(() => vi.useRealTimers());

  const llega = () =>
    versionUpdates.next({
      type: 'VERSION_READY',
      latestVersion: { appData: { version: '2', novedades: ['Algo'] } },
    });

  it('enseña la ventana con las novedades', () => {
    llega();
    expect(a.ventana()).toBe(true);
    expect(a.nueva()?.novedades).toEqual(['Algo']);
  });

  it('espera si hay algo a medio escribir', () => {
    let escribiendo = true;
    a.hayCambios = () => escribiendo;
    llega();
    expect(a.ventana()).toBe(false);
    escribiendo = false;
    a.ofrecer();
    expect(a.ventana()).toBe(true);
  });

  it('«Ahora no» la aparta cuatro horas', () => {
    llega();
    a.aplazar();
    a.ofrecer();
    expect(a.ventana()).toBe(false);
    vi.advanceTimersByTime(4 * 60 * 60_000 + 1);
    a.ofrecer();
    expect(a.ventana()).toBe(true);
  });
});
