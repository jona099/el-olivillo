import { Component, inject, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { Router } from '@angular/router';
import { Sesion } from '../core/sesion';
import { Ocupado } from '../ui/ocupado';

@Component({
  selector: 'app-acceso',
  imports: [
    ReactiveFormsModule,
    MatFormFieldModule,
    MatInputModule,
    MatButtonModule,
    MatIconModule,
    Ocupado,
  ],
  template: `
    <div class="portada"><img src="icons/logo-blanco.svg" width="190" height="190" alt="" /></div>
    <form [formGroup]="formulario" (ngSubmit)="entrar()">
      <h1>Bienvenido a la finca</h1>
      <p class="lema">Entra con tu email y tu contraseña.</p>
      <mat-form-field appearance="outline">
        <mat-label>Email</mat-label>
        <input matInput type="email" formControlName="email" autocomplete="username" />
        <mat-error>Escribe tu email.</mat-error>
      </mat-form-field>
      <mat-form-field appearance="outline">
        <mat-label>Contraseña</mat-label>
        <input
          matInput
          [type]="visible() ? 'text' : 'password'"
          formControlName="clave"
          autocomplete="current-password"
        />
        <button
          mat-icon-button
          matSuffix
          type="button"
          [attr.aria-label]="visible() ? 'Ocultar contraseña' : 'Mostrar contraseña'"
          (click)="visible.set(!visible())"
        >
          <mat-icon [svgIcon]="visible() ? 'no-ver' : 'ver'" />
        </button>
        <mat-error>Escribe tu contraseña.</mat-error>
      </mat-form-field>
      @if (error()) {
        <p class="error" role="alert">{{ error() }}</p>
      }
      <button mat-flat-button type="submit" [appOcupado]="enviando()">Entrar</button>
    </form>
  `,
  styles: `
    :host {
      display: flex;
      flex-direction: column;
      min-height: 100dvh;
      background: var(--color-primario);
    }
    .portada {
      display: grid;
      flex: 1;
      place-items: center;
      min-height: 230px;
      padding: env(safe-area-inset-top) 0 16px;
    }
    .portada img {
      animation: asoma 700ms var(--curva) backwards;
    }
    form {
      padding: 30px 24px calc(32px + env(safe-area-inset-bottom));
      border: 0;
      border-radius: 28px 28px 0 0;
      background: var(--color-fondo);
      --mat-form-field-outlined-label-text-color: var(--color-suave);
      animation: sube 560ms var(--curva) backwards;
    }
    h1 {
      margin: 0;
    }
    .lema {
      margin: 0 0 14px;
      color: var(--color-suave);
    }
    .error {
      margin: 0 0 4px;
      padding: 12px 14px;
      border-radius: 14px;
      background: var(--color-superficie);
    }
    @media (min-width: 600px) {
      :host {
        align-items: center;
        justify-content: center;
      }
      .portada {
        flex: none;
      }
      form {
        box-sizing: border-box;
        width: 420px;
        border-radius: 28px;
      }
    }
    @keyframes asoma {
      from {
        opacity: 0;
        transform: scale(0.9);
      }
    }
    @keyframes sube {
      from {
        transform: translateY(60px);
        opacity: 0;
      }
    }
  `,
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
