import {
  Component,
  DOCUMENT,
  afterRenderEffect,
  computed,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { MatIconModule } from '@angular/material/icon';
import { NavigationEnd, Router, RouterLink, RouterOutlet } from '@angular/router';
import { filter, map } from 'rxjs';
import { AyudaRapida } from './ayuda/ayuda-rapida';
import { Actualizacion } from './core/actualizacion';
import { registrarIconos } from './core/iconos';
import { ParcelaActiva } from './core/parcela';
import { Reloj } from './core/reloj';
import { Sesion } from './core/sesion';
import { Sincronizacion } from './core/sincronizacion';
import { momento } from './labores/momento';
import { Capas } from './ui/capas';
import { type ConCambios, esFormulario } from './ui/transiciones';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, RouterLink, MatIconModule, AyudaRapida, Capas],
  templateUrl: './app.html',
  styleUrl: './app.scss',
})
export class App {
  private readonly router = inject(Router);
  protected readonly sesion = inject(Sesion);
  protected readonly sincronizacion = inject(Sincronizacion);
  private readonly parcela = inject(ParcelaActiva);
  private readonly actualizacion = inject(Actualizacion);
  protected readonly inicial = computed(() =>
    this.parcela.nombreDe(undefined).charAt(0).toUpperCase(),
  );
  protected readonly ayuda = signal(false);
  /** Pantalla que se está viendo. */
  protected abierta: Partial<ConCambios> | null = null;

  /** `dentro`: pantallas que pertenecen a la sección aunque su dirección sea otra. */
  protected readonly secciones = [
    { ruta: '/', nombre: 'Labores', icono: 'labores', dentro: /^\/(labores|$|\?)/ },
    { ruta: '/tareas', nombre: 'Tareas', icono: 'tareas', dentro: /^\/tareas/ },
    { ruta: '/plano', nombre: 'Plano', icono: 'plano', dentro: /^\/(plano|zonas)/ },
    { ruta: '/tiempo', nombre: 'Tiempo', icono: 'sol-nubes', dentro: /^\/tiempo/ },
    {
      ruta: '/mas',
      nombre: 'Más',
      icono: 'mas',
      dentro:
        /^\/(mas|ayuda|agua|luz|cuentas|cosecha|lluvia|inventario|maquinas|cuaderno|poda|comparar|exportar|ajustes|ficha)/,
    },
  ];
  protected readonly url = toSignal(
    this.router.events.pipe(
      filter((e) => e instanceof NavigationEnd),
      map((e) => e.urlAfterRedirects),
    ),
    { initialValue: this.router.url },
  );
  protected readonly seccion = computed(() =>
    this.secciones.findIndex((s) => s.dentro.test(this.url())),
  );

  private readonly reloj = inject(Reloj);
  /** En la portada la cabecera es el cielo del dibujo; en las demás, el fondo. */
  protected readonly cielo = computed(() =>
    /^\/($|\?)/.test(this.url()) ? `cielo-${momento(this.reloj.ahora())}` : '',
  );

  /** Rellenando algo, la barra deja su sitio al botón de guardar. */
  protected readonly conBarra = computed(
    () => !!this.sesion.usuario() && !esFormulario(this.url()),
  );

  constructor() {
    registrarIconos();
    this.actualizacion.hayCambios = () => !!this.abierta?.cambiosSinGuardar?.();
    this.actualizacion.vigilar();
    effect(() => {
      this.url();
      untracked(() => {
        this.ayuda.set(false);
        this.actualizacion.ofrecer();
      });
    });
    // La barra de estado del móvil sigue a la cabecera. En la entrada va la foto.
    const documento = inject(DOCUMENT);
    afterRenderEffect(() => {
      this.cielo();
      this.sesion.usuario();
      const cabecera = documento.querySelector('app-root > header');
      const color = cabecera && getComputedStyle(cabecera).getPropertyValue('--techo');
      documento
        .querySelector('meta[name=theme-color]')
        ?.setAttribute('content', color || '#5b5638');
    });
    // La sesión también puede cerrarse sola, por ejemplo si se revoca desde Supabase.
    effect(() => {
      if (!this.sesion.usuario()) untracked(() => void this.router.navigateByUrl('/entrar'));
    });
  }
}
