import { DOCUMENT, Injectable, computed, effect, inject, signal, untracked } from '@angular/core';
import { Conexion } from './conexion';
import { enVivo } from './en-vivo';
import { Remoto, SinSesion } from './remoto';
import { Sesion } from './sesion';
import { descartarRechazados, sincronizar } from './sincronizar';

const CADA_MS = 3 * 60_000;
/** Tras un fallo se insiste pronto y luego cada vez más espaciado, hasta un minuto. */
const REINTENTO_MS = 4_000;
const REINTENTO_MAX_MS = 60_000;

/** Decide cuándo sincronizar y resume el estado para mostrarlo. */
@Injectable({ providedIn: 'root' })
export class Sincronizacion {
  private readonly sesion = inject(Sesion);
  private readonly conexion = inject(Conexion);
  private readonly remoto = inject(Remoto);
  private readonly documento = inject(DOCUMENT);

  private readonly pendientes = enVivo((bd) => bd.pendientes.toArray(), []);
  readonly porSubir = computed(() => this.pendientes().filter((p) => !p.error).length);
  readonly rechazados = computed(() => this.pendientes().filter((p) => p.error));
  private readonly cola = computed(() =>
    this.pendientes()
      .filter((p) => !p.error)
      .map((p) => p.revision)
      .join(),
  );

  private readonly enCurso = signal(false);
  private readonly fallo = signal<'sesion' | 'servidor' | null>(null);
  readonly ultimaVez = signal<Date | null>(null);
  private repetir = false;
  private fallos = 0;
  private reintento?: ReturnType<typeof setTimeout>;

  private readonly parcelas = enVivo((bd) => bd.parcelas.count(), undefined);
  /** Móvil recién estrenado: todavía no se sabe si hay datos o no. */
  readonly primeraDescarga = computed(
    () => !this.parcelas() && !this.ultimaVez() && !this.fallo() && this.conexion.enLinea(),
  );

  readonly estado = computed(() => {
    if (this.fallo() === 'sesion')
      return { icono: 'alerta', texto: 'Vuelve a entrar para sincronizar' };
    if (this.rechazados().length) return { icono: 'alerta', texto: 'Hay cambios rechazados' };
    const n = this.porSubir();
    const cola = n === 1 ? '1 pendiente' : `${n} pendientes`;
    if (!this.conexion.enLinea())
      return { icono: 'sin-red', texto: n ? `Sin conexión, ${cola}` : 'Sin conexión' };
    if (this.enCurso()) return { icono: 'sincronizando', texto: 'Sincronizando' };
    if (this.fallo())
      return { icono: 'alerta', texto: n ? `Sin subir, ${cola}` : 'Sin sincronizar' };
    return n ? { icono: 'sincronizando', texto: cola } : { icono: 'con-red', texto: 'Al día' };
  });

  constructor() {
    // Lo que se supiera de la sesión anterior no vale para la nueva.
    effect(() => {
      this.sesion.bd();
      this.ultimaVez.set(null);
      this.fallo.set(null);
    });
    // Al entrar, al volver la red y con cada cambio guardado.
    effect(() => {
      this.sesion.bd();
      this.conexion.enLinea();
      this.cola();
      this.fallos = 0;
      untracked(() => void this.ahora());
    });
    this.documento.addEventListener('visibilitychange', () => {
      if (this.documento.visibilityState === 'visible') void this.ahora();
    });
    setInterval(() => void this.ahora(), CADA_MS);
  }

  async ahora(): Promise<void> {
    const bd = this.sesion.bd();
    const usuario = this.sesion.usuario();
    if (!bd || !usuario || !this.conexion.enLinea()) return;
    if (this.enCurso()) {
      this.repetir = true;
      return;
    }
    clearTimeout(this.reintento);
    this.enCurso.set(true);
    try {
      do {
        this.repetir = false;
        await this.remoto.comprobarSesion(usuario.id);
        await sincronizar(bd, this.remoto);
      } while (this.repetir && this.sesion.bd() === bd);
      this.fallo.set(null);
      this.fallos = 0;
      this.ultimaVez.set(new Date());
    } catch (e) {
      if (this.sesion.bd() !== bd) return;
      const sesion = e instanceof SinSesion;
      this.fallo.set(sesion ? 'sesion' : 'servidor');
      // En el campo el móvil suele creer que hay red cuando no llega nada, y no avisa al volver.
      if (!sesion)
        this.reintento = setTimeout(
          () => void this.ahora(),
          Math.min(REINTENTO_MS * 2 ** this.fallos++, REINTENTO_MAX_MS),
        );
    } finally {
      this.enCurso.set(false);
      // Se cambió de usuario durante la pasada.
      if (this.sesion.bd() !== bd) void this.ahora();
    }
  }

  async reintentarRechazados(): Promise<void> {
    const bd = this.sesion.bd();
    await bd?.pendientes.toCollection().modify((p) => {
      delete p.error;
    });
    await this.ahora();
  }

  async descartarRechazados(): Promise<void> {
    const bd = this.sesion.bd();
    if (bd) await descartarRechazados(bd);
    await this.ahora();
  }
}
