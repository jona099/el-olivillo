import { DatePipe, Location } from '@angular/common';
import { Component, type OnInit, computed, effect, inject, input, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatListModule } from '@angular/material/list';
import { MatSelectModule } from '@angular/material/select';
import { MatSnackBar } from '@angular/material/snack-bar';
import { Router, RouterLink } from '@angular/router';
import { type Forma, TIPOS_ZONA, type TipoZona, type Zona } from '../core/bd-local';
import { enVivo } from '../core/en-vivo';
import { textoRepeticion } from '../core/fechas';
import { textoSuperficie } from '../core/geometria';
import { ParcelaActiva } from '../core/parcela';
import { Sesion } from '../core/sesion';
import { detalleLabor, tituloLabor } from '../labores/tipos';
import { TIPO_ZONA } from './tipos';

const texto = (maximo: number) =>
  new FormControl('', { nonNullable: true, validators: Validators.maxLength(maximo) });

@Component({
  selector: 'app-ficha-zona',
  imports: [
    DatePipe,
    ReactiveFormsModule,
    RouterLink,
    MatButtonModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatListModule,
    MatSelectModule,
  ],
  templateUrl: './ficha-zona.html',
  styleUrl: './ficha-zona.scss',
})
export class FichaZona implements OnInit {
  /** Llega de la ruta; falta al crear una zona recién dibujada. */
  readonly id = input<string>();

  private readonly sesion = inject(Sesion);
  private readonly router = inject(Router);
  private readonly avisos = inject(MatSnackBar);
  protected readonly parcela = inject(ParcelaActiva);
  protected readonly tipos = TIPOS_ZONA;
  protected readonly tipo = TIPO_ZONA;
  protected readonly titulo = tituloLabor;
  protected readonly detalle = detalleLabor;
  protected readonly repeticion = textoRepeticion;
  protected readonly textoSuperficie = textoSuperficie;

  /** Forma dibujada en el plano, que llega con la navegación. */
  private readonly dibujo = inject(Location).getState() as {
    geometria?: Forma;
    superficie_m2?: number;
  } | null;

  private readonly zonas = enVivo((bd) => bd.zonas.toArray(), undefined);
  protected readonly zona = computed(() =>
    this.zonas()?.find((z) => z.id === this.id() && !z.borrado_en),
  );
  protected readonly noExiste = computed(() => !!this.id() && !!this.zonas() && !this.zona());
  protected readonly superficie_m2 = computed(
    () => this.zona()?.superficie_m2 ?? this.dibujo?.superficie_m2 ?? 0,
  );
  private readonly todasLasLabores = enVivo(
    (bd) => bd.labores.orderBy('fecha').reverse().toArray(),
    [],
  );
  protected readonly labores = computed(() =>
    this.todasLasLabores().filter((l) => l.zona_id === this.id() && !l.borrado_en),
  );
  private readonly todasLasTareas = enVivo((bd) => bd.tareas.orderBy('fecha').toArray(), []);
  protected readonly tareas = computed(() =>
    this.todasLasTareas().filter((t) => t.zona_id === this.id() && !t.borrado_en && !t.hecha_en),
  );
  protected readonly guardando = signal(false);

  protected readonly formulario = new FormGroup({
    nombre: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.pattern(/\S/), Validators.maxLength(100)],
    }),
    tipo: new FormControl<TipoZona | null>(null, Validators.required),
    cultivo: texto(100),
    variedad: texto(100),
    arboles: new FormControl<number | null>(null, [
      Validators.min(0),
      Validators.max(1_000_000),
      Validators.pattern(/^\d*$/),
    ]),
    marco: texto(50),
    ano_plantacion: new FormControl<number | null>(null, [
      Validators.min(1000),
      Validators.max(2200),
      Validators.pattern(/^\d*$/),
    ]),
    nota: texto(5000),
  });

  constructor() {
    // El permiso se lee de la base local y puede llegar después de abrir la pantalla.
    effect(() => {
      if (this.parcela.puedeEditar()) this.formulario.enable();
      else this.formulario.disable();
    });
  }

  async ngOnInit(): Promise<void> {
    const id = this.id();
    if (!id) {
      if (!this.dibujo?.geometria) await this.router.navigateByUrl('/plano');
      return;
    }
    const zona = await this.sesion.bd()?.zonas.get(id);
    if (zona) this.formulario.patchValue(zona);
  }

  protected async guardar(): Promise<void> {
    const bd = this.sesion.bd();
    const parcela_id = this.parcela.parcela()?.id;
    if (this.formulario.invalid || !bd || !parcela_id || this.guardando()) return;
    const base =
      this.zona() ??
      (this.dibujo?.geometria && {
        id: crypto.randomUUID(),
        parcela_id,
        creado_en: new Date().toISOString(),
        borrado_en: null,
        geometria: this.dibujo.geometria,
        superficie_m2: this.superficie_m2(),
      });
    if (!base) return;
    this.guardando.set(true);
    const v = this.formulario.getRawValue();
    const fila: Zona = {
      ...base,
      ...v,
      nombre: v.nombre.trim(),
      tipo: v.tipo!,
      cultivo: v.cultivo.trim(),
      variedad: v.variedad.trim(),
      marco: v.marco.trim(),
      nota: v.nota.trim(),
    };
    try {
      await bd.guardar([{ tabla: 'zonas', fila }]);
      await this.router.navigateByUrl('/plano');
    } catch {
      this.guardando.set(false);
      this.avisos.open('No se ha guardado. Revisa si queda espacio en el móvil.', 'Cerrar');
    }
  }

  protected async borrar(): Promise<void> {
    const bd = this.sesion.bd();
    const zona = this.zona();
    if (!bd || !zona) return;
    await bd.guardar([{ tabla: 'zonas', fila: { ...zona, borrado_en: new Date().toISOString() } }]);
    await this.router.navigateByUrl('/plano');
    this.avisos
      .open('Zona borrada. Sus labores se conservan.', 'Deshacer', { duration: 8000 })
      .onAction()
      .subscribe(() => void bd.guardar([{ tabla: 'zonas', fila: zona }]));
  }
}
