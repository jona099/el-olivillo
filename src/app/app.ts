import { Component, effect, inject, untracked } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatToolbarModule } from '@angular/material/toolbar';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { Actualizacion } from './core/actualizacion';
import { registrarIconos } from './core/iconos';
import { Sesion } from './core/sesion';
import { Sincronizacion } from './core/sincronizacion';

@Component({
  selector: 'app-root',
  imports: [
    RouterOutlet,
    RouterLink,
    RouterLinkActive,
    MatToolbarModule,
    MatIconModule,
    MatButtonModule,
  ],
  templateUrl: './app.html',
  styleUrl: './app.scss',
})
export class App {
  private readonly router = inject(Router);
  protected readonly sesion = inject(Sesion);
  protected readonly sincronizacion = inject(Sincronizacion);

  constructor() {
    registrarIconos();
    inject(Actualizacion).vigilar();
    // La sesión también puede cerrarse sola, por ejemplo si se revoca desde Supabase.
    effect(() => {
      if (!this.sesion.usuario()) untracked(() => void this.router.navigateByUrl('/entrar'));
    });
  }
}
