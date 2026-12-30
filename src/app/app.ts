import { Component, computed, effect, inject, untracked } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { MatIconModule } from '@angular/material/icon';
import { NavigationEnd, Router, RouterLink, RouterOutlet } from '@angular/router';
import { filter, map } from 'rxjs';
import { Actualizacion } from './core/actualizacion';
import { registrarIconos } from './core/iconos';
import { Sesion } from './core/sesion';
import { Sincronizacion } from './core/sincronizacion';
import { Capas } from './ui/capas';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, RouterLink, MatIconModule, Capas],
  templateUrl: './app.html',
  styleUrl: './app.scss',
})
export class App {
  private readonly router = inject(Router);
  protected readonly sesion = inject(Sesion);
  protected readonly sincronizacion = inject(Sincronizacion);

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
        /^\/(mas|agua|luz|cuentas|cosecha|lluvia|inventario|maquinas|cuaderno|poda|comparar|exportar|ajustes|ficha)/,
    },
  ];
  private readonly url = toSignal(
    this.router.events.pipe(
      filter((e) => e instanceof NavigationEnd),
      map((e) => e.urlAfterRedirects),
    ),
    { initialValue: this.router.url },
  );
  protected readonly seccion = computed(() =>
    this.secciones.findIndex((s) => s.dentro.test(this.url())),
  );

  constructor() {
    registrarIconos();
    inject(Actualizacion).vigilar();
    // La sesión también puede cerrarse sola, por ejemplo si se revoca desde Supabase.
    effect(() => {
      if (!this.sesion.usuario()) untracked(() => void this.router.navigateByUrl('/entrar'));
    });
  }
}
