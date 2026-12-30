import { Component, inject, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { Router } from '@angular/router';
import { Sesion } from '../core/sesion';

@Component({
  selector: 'app-acceso',
  imports: [ReactiveFormsModule, MatFormFieldModule, MatInputModule, MatButtonModule],
  template: `
    <img src="icons/logo.svg" width="176" height="176" alt="" />
    <form [formGroup]="formulario" (ngSubmit)="entrar()">
      <h1>Entrar</h1>
      <mat-form-field appearance="outline">
        <mat-label>Email</mat-label>
        <input matInput type="email" formControlName="email" autocomplete="username" />
        <mat-error>Escribe tu email.</mat-error>
      </mat-form-field>
      <mat-form-field appearance="outline">
        <mat-label>Contraseña</mat-label>
        <input matInput type="password" formControlName="clave" autocomplete="current-password" />
        <mat-error>Escribe tu contraseña.</mat-error>
      </mat-form-field>
      @if (error()) {
        <p class="error" role="alert">{{ error() }}</p>
      }
      <button mat-flat-button type="submit" [disabled]="enviando()">
        {{ enviando() ? 'Entrando…' : 'Entrar' }}
      </button>
    </form>
  `,
  styles: `
    form {
      max-width: 400px;
      margin: 0 auto;
    }
    img {
      display: block;
      margin: 0 auto 20px;
    }
  `,
})
export class Acceso {
  private readonly sesion = inject(Sesion);
  private readonly router = inject(Router);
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
