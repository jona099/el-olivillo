import { Location } from '@angular/common';
import { Component, type OnInit, computed, effect, inject, input, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { Router, RouterLink } from '@angular/router';
import type { Forma, TipoZona, Zona } from '../core/bd-local';
import { enVivo } from '../core/en-vivo';
import { fechaCorta, textoRepeticion } from '../core/fechas';
import { textoSuperficie } from '../core/geometria';
import { ParcelaActiva } from '../core/parcela';
import { Sesion } from '../core/sesion';
import { detalleLabor, tituloLabor } from '../labores/tipos';
import { Cabecera } from '../ui/cabecera';
import { Campo } from '../ui/campo';
import { Esqueleto } from '../ui/esqueleto';
import { type Fila, ListaFilas } from '../ui/filas';
import { todoBien } from '../ui/formularios';
import { Interfaz } from '../ui/interfaz';
import { Ocupado } from '../ui/ocupado';
import { Opciones } from '../ui/opciones';
import type { ConCambios } from '../ui/transiciones';
import { Vacio } from '../ui/vacio';
import { OPCIONES_TIPO_ZONA, TIPO_ZONA } from './tipos';

const texto = (maximo: number) =>
  new FormControl('', { nonNullable: true, validators: Validators.maxLength(maximo) });

@Component({
  selector: 'app-ficha-zona',
  imports: [
    ReactiveFormsModule,
    RouterLink,
    MatButtonModule,
    MatIconModule,
    Cabecera,
    Campo,
    Esqueleto,
    ListaFilas,
    Ocupado,
    Opciones,
    Vacio,
  ],
  templateUrl: './ficha-zona.html',
  styleUrl: './ficha-zona.scss',
})
export class FichaZona implements OnInit, ConCambios {
  /** Llega de la ruta; falta al crear una zona recién dibujada. */
  readonly id = input<string>();

  private readonly sesion = inject(Sesion);
  private readonly router = inject(Router);
  private readonly ui = inject(Interfaz);
  protected readonly parcela = inject(ParcelaActiva);
  protected readonly tipos = OPCIONES_TIPO_ZONA;
  protected readonly tipo = TIPO_ZONA;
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
  protected readonly cargando = computed(() => !!this.id() && !this.zonas());
  protected readonly superficie_m2 = computed(
    () => this.zona()?.superficie_m2 ?? this.dibujo?.superficie_m2 ?? 0,
  );
  private readonly todasLasLabores = enVivo(
    (bd) => bd.labores.orderBy('fecha').reverse().toArray(),
    [],
  );
  protected readonly labores = computed<Fila[]>(() =>
    this.todasLasLabores()
      .filter((l) => l.zona_id === this.id() && !l.borrado_en)
      .map((l) => ({
        id: l.id,
        enlace: ['/labores', l.id],
        parametros: { zona: this.id() },
        icono: l.tipo,
        titulo: tituloLabor(l),
        linea: fechaCorta(l.fecha) + detalleLabor(l),
      })),
  );
  private readonly todasLasTareas = enVivo((bd) => bd.tareas.orderBy('fecha').toArray(), []);
  protected readonly tareas = computed<Fila[]>(() =>
    this.todasLasTareas()
      .filter((t) => t.zona_id === this.id() && !t.borrado_en && !t.hecha_en)
      .map((t) => ({
        id: t.id,
        enlace: ['/tareas', t.id],
        parametros: { zona: this.id() },
        icono: 'tareas',
        titulo: t.titulo,
        linea: [fechaCorta(t.fecha), textoRepeticion(t)].filter(Boolean).join(' · '),
      })),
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

  cambiosSinGuardar(): boolean {
    // Una zona nueva ya trae el dibujo, aunque no se haya escrito nada.
    const dibujada = !this.id() && !!this.dibujo?.geometria;
    return !this.guardando() && (this.formulario.dirty || dibujada);
  }

  protected async guardar(): Promise<void> {
    const bd = this.sesion.bd();
    const parcela_id = this.parcela.parcela()?.id;
    if (!bd || !parcela_id || this.guardando() || !todoBien(this.formulario, this.ui)) return;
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
      this.ui.exito(this.id() ? 'Zona guardada' : 'Zona creada');
    } catch {
      this.guardando.set(false);
      this.ui.error('No se ha guardado. Revisa si queda espacio en el móvil.');
    }
  }

  protected async borrar(): Promise<void> {
    const bd = this.sesion.bd();
    const zona = this.zona();
    if (!bd || !zona) return;
    const si = await this.ui.confirmar({
      titulo: `¿Borrar ${zona.nombre}?`,
      texto: 'Desaparecerá del plano. Sus labores se conservan.',
      aceptar: 'Borrar',
      peligro: true,
    });
    if (!si) return;
    this.guardando.set(true);
    await bd.guardar([{ tabla: 'zonas', fila: { ...zona, borrado_en: new Date().toISOString() } }]);
    await this.router.navigateByUrl('/plano');
    this.ui.exito('Zona borrada. Sus labores se conservan.', {
      texto: 'Deshacer',
      hacer: () => bd.guardar([{ tabla: 'zonas', fila: zona }]),
    });
  }
}
