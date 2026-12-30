import { DatePipe } from '@angular/common';
import { Component, inject, signal, viewChild } from '@angular/core';
import {
  FormControl,
  FormGroup,
  FormGroupDirective,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatSnackBar } from '@angular/material/snack-bar';
import { RouterLink } from '@angular/router';
import { ParcelaActiva } from '../core/parcela';
import { Sesion } from '../core/sesion';
import { Sincronizacion } from '../core/sincronizacion';
import { AvisosMovil } from '../tiempo/avisos-movil';

@Component({
  selector: 'app-cuenta',
  imports: [
    DatePipe,
    ReactiveFormsModule,
    RouterLink,
    MatFormFieldModule,
    MatInputModule,
    MatButtonModule,
    MatIconModule,
  ],
  templateUrl: './cuenta.html',
  styleUrl: './cuenta.scss',
})
export class Cuenta {
  private readonly avisos = inject(MatSnackBar);
  protected readonly sesion = inject(Sesion);
  protected readonly sincronizacion = inject(Sincronizacion);
  private readonly avisosMovil = inject(AvisosMovil);
  protected readonly parcela = inject(ParcelaActiva);

  protected readonly confirmarSalida = signal(false);
  protected readonly confirmarDescarte = signal(false);
  protected readonly enviando = signal(false);
  protected readonly error = signal<string | null>(null);
  private readonly directiva = viewChild.required(FormGroupDirective);
  protected readonly formulario = new FormGroup({
    vieja: new FormControl('', { nonNullable: true, validators: Validators.required }),
    nueva: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.minLength(10)],
    }),
  });

  protected async cambiarClave(): Promise<void> {
    if (this.formulario.invalid || this.enviando()) return;
    this.enviando.set(true);
    const { vieja, nueva } = this.formulario.getRawValue();
    const error = await this.sesion.cambiarClave(vieja, nueva);
    this.enviando.set(false);
    this.error.set(error);
    if (error) return;
    this.directiva().resetForm();
    this.avisos.open('Contraseña cambiada', undefined, { duration: 4000 });
  }

  protected async descartar(): Promise<void> {
    this.confirmarDescarte.set(false);
    await this.sincronizacion.descartarRechazados();
  }

  protected async salir(): Promise<void> {
    const sinSubir = this.sincronizacion.porSubir() + this.sincronizacion.rechazados().length;
    if (sinSubir && !this.confirmarSalida()) {
      this.confirmarSalida.set(true);
      return;
    }
    await this.avisosMovil.desactivar().catch(() => undefined);
    await this.sesion.salir();
  }
}
