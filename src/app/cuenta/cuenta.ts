import { DatePipe } from '@angular/common';
import { Component, computed, inject, signal, viewChild } from '@angular/core';
import {
  FormControl,
  FormGroup,
  FormGroupDirective,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { RouterLink } from '@angular/router';
import { Actualizacion } from '../core/actualizacion';
import { Conexion } from '../core/conexion';
import { ParcelaActiva } from '../core/parcela';
import { Sesion } from '../core/sesion';
import { Sincronizacion } from '../core/sincronizacion';
import { AvisosMovil } from '../tiempo/avisos-movil';
import { VERSION } from '../core/version';
import { Cabecera } from '../ui/cabecera';
import { Campo } from '../ui/campo';
import { Interfaz } from '../ui/interfaz';
import { Ocupado } from '../ui/ocupado';
import { Sello } from '../ui/sello';

@Component({
  selector: 'app-cuenta',
  imports: [
    DatePipe,
    ReactiveFormsModule,
    RouterLink,
    MatButtonModule,
    MatIconModule,
    Cabecera,
    Campo,
    Ocupado,
    Sello,
  ],
  templateUrl: './cuenta.html',
  styleUrl: './cuenta.scss',
})
export class Cuenta {
  private readonly ui = inject(Interfaz);
  protected readonly sesion = inject(Sesion);
  protected readonly sincronizacion = inject(Sincronizacion);
  private readonly conexion = inject(Conexion);
  protected readonly avisosMovil = inject(AvisosMovil);
  protected readonly parcela = inject(ParcelaActiva);

  protected readonly inicial = computed(() =>
    this.parcela.nombreDe(undefined).charAt(0).toUpperCase(),
  );
  protected readonly actualizacion = inject(Actualizacion);
  protected readonly version = VERSION;
  protected readonly buscando = signal(false);
  protected readonly sincronizando = signal(false);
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

  /** Si la encuentra, la ventana sale sola. */
  protected async buscarVersion(): Promise<void> {
    if (this.actualizacion.nueva()) return this.actualizacion.ventana.set(true);
    this.buscando.set(true);
    const hay = await this.actualizacion.buscar();
    this.buscando.set(false);
    if (hay === null) this.ui.info('No se ha podido mirar. Hace falta cobertura.');
    else if (!hay) this.ui.exito('Ya tienes la última versión');
  }

  protected async cambiarClave(): Promise<void> {
    this.formulario.markAllAsTouched();
    if (this.formulario.invalid || this.enviando()) return;
    this.enviando.set(true);
    const { vieja, nueva } = this.formulario.getRawValue();
    const error = await this.sesion.cambiarClave(vieja, nueva);
    this.enviando.set(false);
    this.error.set(error);
    if (error) return;
    this.directiva().resetForm();
    this.ui.exito('Contraseña cambiada');
  }

  protected async sincronizar(): Promise<void> {
    if (!this.conexion.enLinea()) {
      this.ui.info('Sin conexión. Se subirá solo cuando haya cobertura.');
      return;
    }
    this.sincronizando.set(true);
    await this.sincronizacion.ahora();
    this.sincronizando.set(false);
    if (this.sincronizacion.estado().icono === 'con-red') this.ui.exito('Todo sincronizado');
  }

  protected async descartar(): Promise<void> {
    const si = await this.ui.confirmar({
      titulo: '¿Descartar esos cambios?',
      texto: 'Se pierden para siempre y se recupera lo que tenga el servidor.',
      aceptar: 'Descartar',
      peligro: true,
    });
    if (si) await this.sincronizacion.descartarRechazados();
  }

  protected async salir(): Promise<void> {
    const sinSubir = this.sincronizacion.porSubir() + this.sincronizacion.rechazados().length;
    const si = await this.ui.confirmar(
      sinSubir
        ? {
            titulo: 'Hay cambios sin subir',
            texto: 'Si sales ahora, se pierden para siempre.',
            aceptar: 'Salir y perderlos',
            cancelar: 'Quedarme',
            peligro: true,
          }
        : {
            titulo: '¿Cerrar sesión?',
            texto: 'Se borran los datos de este móvil. Lo sincronizado no se pierde.',
            aceptar: 'Cerrar sesión',
          },
    );
    if (!si) return;
    await this.ui.esperar(
      'Cerrando sesión…',
      this.avisosMovil
        .desactivar()
        .catch(() => undefined)
        .then(() => this.sesion.salir()),
    );
  }
}
