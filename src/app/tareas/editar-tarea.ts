import { DatePipe } from '@angular/common';
import { Component, type OnInit, computed, effect, inject, input, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { Router, RouterLink } from '@angular/router';
import { type Tarea, type TipoLabor, UNIDADES, type Unidad } from '../core/bd-local';
import { enVivo } from '../core/en-vivo';
import { VARIAS, hoy } from '../core/fechas';
import { ParcelaActiva } from '../core/parcela';
import { Sesion } from '../core/sesion';
import { OPCIONES_LABOR } from '../labores/tipos';
import { Cabecera } from '../ui/cabecera';
import { Campo } from '../ui/campo';
import { Esqueleto } from '../ui/esqueleto';
import { atajosFuturo, todoBien } from '../ui/formularios';
import { Interfaz } from '../ui/interfaz';
import { Ocupado } from '../ui/ocupado';
import { type Opcion, Opciones } from '../ui/opciones';
import { Sello } from '../ui/sello';
import type { ConCambios } from '../ui/transiciones';
import { Vacio } from '../ui/vacio';
import { opcionesZona } from '../zonas/tipos';

@Component({
  selector: 'app-editar-tarea',
  imports: [
    DatePipe,
    ReactiveFormsModule,
    RouterLink,
    MatButtonModule,
    MatIconModule,
    MatSlideToggleModule,
    Cabecera,
    Campo,
    Esqueleto,
    Ocupado,
    Opciones,
    Sello,
    Vacio,
  ],
  templateUrl: './editar-tarea.html',
  styleUrl: './editar-tarea.scss',
})
export class EditarTarea implements OnInit, ConCambios {
  /** Llega de la ruta; falta al crear una tarea nueva. */
  readonly id = input<string>();
  /** Zona elegida de antemano al crearla desde su ficha (?zona=). */
  readonly zona = input<string>();
  /** Tarea propuesta desde otra pantalla, como la poda. */
  readonly titulo = input<string>();
  readonly fecha = input<string>();

  private readonly sesion = inject(Sesion);
  private readonly router = inject(Router);
  private readonly ui = inject(Interfaz);
  protected readonly parcela = inject(ParcelaActiva);
  protected readonly tipos: Opcion[] = [
    { valor: null, nombre: 'Ninguna', icono: 'quitar' },
    ...OPCIONES_LABOR,
  ];
  protected readonly desdeCuando: Opcion[] = [
    { valor: 'prevista', nombre: 'La fecha prevista' },
    { valor: 'hecha', nombre: 'El día en que se hace' },
  ];
  protected readonly atajos = atajosFuturo();
  protected readonly unidades = UNIDADES;
  protected readonly nombreUnidad = VARIAS;

  protected readonly tarea = signal<Tarea | null>(null);
  protected readonly noExiste = signal(false);
  protected readonly cargando = computed(() => !!this.id() && !this.tarea() && !this.noExiste());
  protected readonly guardando = signal(false);

  private readonly todasLasZonas = enVivo((bd) => bd.zonas.toArray(), []);
  protected readonly zonas = computed(() =>
    this.todasLasZonas()
      .filter((z) => !z.borrado_en || z.id === this.tarea()?.zona_id)
      .sort((a, b) => a.nombre.localeCompare(b.nombre)),
  );
  protected readonly opcionesDeZona = computed(() => opcionesZona(this.zonas()));
  private readonly todasLasHechas = enVivo((bd) => bd.tareas_hechas.toArray(), []);
  private readonly labores = enVivo((bd) => bd.labores.toArray(), []);
  protected readonly hechas = computed(() => {
    const vivas = new Set(
      this.labores()
        .filter((l) => !l.borrado_en)
        .map((l) => l.id),
    );
    return this.todasLasHechas()
      .filter((h) => h.tarea_id === this.id() && !h.borrado_en)
      .sort((a, b) => b.fecha.localeCompare(a.fecha))
      .map((h) => ({ ...h, labor: h.labor_id && vivas.has(h.labor_id) ? h.labor_id : null }));
  });

  protected readonly formulario = new FormGroup({
    titulo: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.pattern(/\S/), Validators.maxLength(200)],
    }),
    fecha: new FormControl(hoy(), { nonNullable: true, validators: Validators.required }),
    zona_id: new FormControl<string | null>(null),
    tipo: new FormControl<TipoLabor | null>(null),
    repite: new FormControl(false, { nonNullable: true }),
    cada: new FormControl<number | null>(1, [
      Validators.required,
      Validators.min(1),
      Validators.max(1000),
      Validators.pattern(/^\d*$/),
    ]),
    unidad: new FormControl<Unidad>('meses', { nonNullable: true }),
    desde: new FormControl<Tarea['repetir_desde']>('prevista', { nonNullable: true }),
    nota: new FormControl('', { nonNullable: true, validators: Validators.maxLength(5000) }),
  });

  constructor() {
    effect(() => {
      if (this.parcela.puedeEditar()) this.formulario.enable();
      else this.formulario.disable();
    });
  }

  async ngOnInit(): Promise<void> {
    const id = this.id();
    if (!id) {
      this.formulario.patchValue({
        zona_id: this.zona() ?? null,
        titulo: this.titulo() ?? '',
        fecha: this.fecha() ?? hoy(),
      });
      return;
    }
    const tarea = await this.sesion.bd()?.tareas.get(id);
    if (!tarea || tarea.borrado_en) {
      this.noExiste.set(true);
      return;
    }
    this.tarea.set(tarea);
    this.formulario.patchValue({
      ...tarea,
      repite: !!tarea.repetir_cada,
      cada: tarea.repetir_cada ?? 1,
      unidad: tarea.repetir_unidad ?? 'meses',
      desde: tarea.repetir_desde,
    });
  }

  cambiosSinGuardar(): boolean {
    return !this.guardando() && this.formulario.dirty;
  }

  /** Un número mal escrito no debe impedir guardar cuando ya no se ve. */
  protected alCambiarRepite(): void {
    const { repite, cada } = this.formulario.controls;
    if (!repite.value && cada.invalid) cada.setValue(1);
  }

  protected async guardar(): Promise<void> {
    const bd = this.sesion.bd();
    const anterior = this.tarea();
    const parcela_id = anterior?.parcela_id ?? this.parcela.parcela()?.id;
    if (!bd || !parcela_id || this.guardando() || !todoBien(this.formulario, this.ui)) return;
    this.guardando.set(true);
    const v = this.formulario.getRawValue();
    const fila: Tarea = {
      ...(anterior ?? {
        id: crypto.randomUUID(),
        parcela_id,
        creado_en: new Date().toISOString(),
        borrado_en: null,
      }),
      titulo: v.titulo.trim(),
      tipo: v.tipo,
      zona_id: v.zona_id,
      fecha: v.fecha,
      // Al cambiar la fecha a mano, las repeticiones se cuentan desde la nueva.
      inicio: anterior?.fecha === v.fecha ? anterior.inicio : v.fecha,
      repetir_cada: v.repite ? v.cada : null,
      repetir_unidad: v.repite ? v.unidad : null,
      repetir_desde: v.desde,
      nota: v.nota.trim(),
      hecha_en: v.repite ? null : (anterior?.hecha_en ?? null),
    };
    try {
      await bd.guardar([{ tabla: 'tareas', fila }]);
      this.volver();
      this.ui.exito(anterior ? 'Tarea guardada' : 'Tarea creada');
    } catch {
      this.guardando.set(false);
      this.ui.error('No se ha guardado. Revisa si queda espacio en el móvil.');
    }
  }

  /** A la ficha de la zona si se vino de ella; si no, a la lista. */
  protected readonly volver = (): void => {
    if (this.zona()) void this.router.navigate(['/zonas', this.zona()]);
    else void this.router.navigateByUrl('/tareas');
  };

  /** Para corregir un error pasado el tiempo de «Deshacer». La labor apuntada se conserva. */
  protected async reabrir(): Promise<void> {
    const bd = this.sesion.bd();
    const tarea = this.tarea();
    if (!bd || !tarea) return;
    const pendiente = { ...tarea, hecha_en: null };
    const borrado_en = new Date().toISOString();
    await bd.guardar([
      { tabla: 'tareas', fila: pendiente },
      ...this.todasLasHechas()
        .filter((h) => h.tarea_id === tarea.id && h.prevista === tarea.fecha && !h.borrado_en)
        .map((h) => ({ tabla: 'tareas_hechas' as const, fila: { ...h, borrado_en } })),
    ]);
    this.tarea.set(pendiente);
    this.ui.exito('Vuelve a estar pendiente');
  }

  protected async borrar(): Promise<void> {
    const bd = this.sesion.bd();
    const tarea = this.tarea();
    if (!bd || !tarea) return;
    const si = await this.ui.confirmar({
      titulo: '¿Borrar esta tarea?',
      texto: tarea.repetir_cada
        ? 'Dejará de repetirse. Las labores apuntadas se conservan.'
        : 'Se borrará también en los demás móviles.',
      aceptar: 'Borrar',
      peligro: true,
    });
    if (!si) return;
    this.guardando.set(true);
    await bd.guardar([
      { tabla: 'tareas', fila: { ...tarea, borrado_en: new Date().toISOString() } },
    ]);
    await this.router.navigateByUrl('/tareas');
    this.ui.exito('Tarea borrada. Sus labores se conservan.', {
      texto: 'Deshacer',
      hacer: () => bd.guardar([{ tabla: 'tareas', fila: tarea }]),
    });
  }
}
