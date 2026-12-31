import { Component, inject, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { Router } from '@angular/router';
import { Sesion } from '../core/sesion';
import { Campo } from '../ui/campo';
import { Ocupado } from '../ui/ocupado';

/** El olivar arriba y, bajo tierra, el formulario. */
@Component({
  selector: 'app-acceso',
  imports: [ReactiveFormsModule, MatButtonModule, MatIconModule, Campo, Ocupado],
  template: `
    <picture aria-hidden="true">
      <source media="(min-width: 840px)" srcset="fotos/olivar.avif" />
      <img src="fotos/olivar-movil.avif" alt="" fetchpriority="high" />
    </picture>
    <div class="suelo">
      <header>
        <img src="icons/logo-blanco.svg" width="112" height="112" alt="" />
        <h1>El Olivillo</h1>
        <p>Labores, riego y cosecha de la finca, siempre a mano.</p>
      </header>
      <form [formGroup]="formulario" (ngSubmit)="entrar()">
        <app-campo etiqueta="Email" icono="email" siFalla="Escribe tu email completo.">
          <input
            type="email"
            formControlName="email"
            autocomplete="username"
            autocapitalize="none"
            enterkeyhint="next"
            placeholder="nombre@correo.es"
          />
        </app-campo>
        <app-campo etiqueta="Contraseña" icono="candado" siFalla="Escribe tu contraseña.">
          <input
            [type]="visible() ? 'text' : 'password'"
            formControlName="clave"
            autocomplete="current-password"
            enterkeyhint="go"
          />
          <button
            mat-icon-button
            type="button"
            [attr.aria-label]="visible() ? 'Ocultar contraseña' : 'Mostrar contraseña'"
            (click)="visible.set(!visible())"
          >
            <mat-icon [svgIcon]="visible() ? 'no-ver' : 'ver'" />
          </button>
        </app-campo>
        @if (error()) {
          <p class="rechazo" role="alert">
            <mat-icon svgIcon="error" aria-hidden="true" />{{ error() }}
          </p>
        }
        <button mat-flat-button type="submit" [appOcupado]="enviando()">Entrar</button>
      </form>
      <details>
        <summary>¿No puedes entrar?</summary>
        <ul>
          <li>La primera vez hace falta cobertura. Después ya funciona sin ella.</li>
          <li>Toca el ojo para comprobar que la contraseña está bien escrita.</li>
          <li>
            Las cuentas las crea quien lleva la finca. Si has olvidado la contraseña, pídele que te
            ponga una nueva.
          </li>
        </ul>
      </details>
    </div>
  `,
  styleUrl: './acceso.scss',
})
export class Acceso {
  private readonly sesion = inject(Sesion);
  private readonly router = inject(Router);
  protected readonly visible = signal(false);
  protected readonly enviando = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly formulario = new FormGroup({
    email: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.email],
    }),
    clave: new FormControl('', { nonNullable: true, validators: Validators.required }),
  });

  protected async entrar(): Promise<void> {
    this.formulario.markAllAsTouched();
    if (this.formulario.invalid || this.enviando()) return;
    this.enviando.set(true);
    this.error.set(null);
    const { email, clave } = this.formulario.getRawValue();
    const error = await this.sesion.entrar(email.trim(), clave);
    this.enviando.set(false);
    if (error) this.error.set(error);
    else await this.router.navigateByUrl('/');
  }
}
