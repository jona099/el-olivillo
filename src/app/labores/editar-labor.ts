import {
  Component,
  type OnDestroy,
  type OnInit,
  computed,
  effect,
  inject,
  input,
  signal,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { Router } from '@angular/router';
import { map } from 'rxjs';
import { costeRiego } from '../calculos/luz';
import { AjustesFinca } from '../core/ajustes';
import type { Apero, Foto, Labor, TipoLabor } from '../core/bd-local';
import { enVivo } from '../core/en-vivo';
import { hoy } from '../core/fechas';
import { comprimir } from '../core/imagen';
import { ParcelaActiva } from '../core/parcela';
import { Precios } from '../core/precios';
import { Sesion } from '../core/sesion';
import { Cabecera } from '../ui/cabecera';
import { Campo } from '../ui/campo';
import { Esqueleto } from '../ui/esqueleto';
import { atajosPasado, todoBien } from '../ui/formularios';
import { Interfaz } from '../ui/interfaz';
import { Ocupado } from '../ui/ocupado';
import { type Opcion, Opciones } from '../ui/opciones';
import type { ConCambios } from '../ui/transiciones';
import { Vacio } from '../ui/vacio';
import { opcionesZona } from '../zonas/tipos';
import { FotoLabor } from './foto';
import { OPCIONES_APERO, OPCIONES_LABOR } from './tipos';

@Component({
  selector: 'app-editar-labor',
  imports: [
    ReactiveFormsModule,
    MatButtonModule,
    MatIconModule,
    Cabecera,
    Campo,
    FotoLabor,
    Esqueleto,
    Ocupado,
    Opciones,
    Vacio,
  ],
  templateUrl: './editar-labor.html',
  styleUrl: './editar-labor.scss',
})
export class EditarLabor implements OnInit, OnDestroy, ConCambios {
  /** Llega de la ruta; falta al crear una labor nueva. */
  readonly id = input<string>();
  /** Zona elegida de antemano al apuntar desde su ficha (?zona=). */
  readonly zona = input<string>();
  /** Datos de un riego programado que se da por hecho. */
  readonly tipo = input<TipoLabor>();
  readonly fecha = input<string>();
  readonly hora = input<string>();
  readonly horas = input<string>();
  readonly zona_id = input<string>();

  private readonly sesion = inject(Sesion);
  private readonly router = inject(Router);
  private readonly ui = inject(Interfaz);
  protected readonly parcela = inject(ParcelaActiva);
  protected readonly tipos = OPCIONES_LABOR;
  protected readonly aperos = OPCIONES_APERO;
  protected readonly atajos = atajosPasado();

  private readonly todasLasZonas = enVivo((bd) => bd.zonas.toArray(), []);
  /** Las borradas solo aparecen si la labor ya era de una de ellas. */
  protected readonly zonas = computed(() =>
    this.todasLasZonas()
      .filter((z) => !z.borrado_en || z.id === this.labor()?.zona_id)
      .sort((a, b) => a.nombre.localeCompare(b.nombre)),
  );
  protected readonly opcionesDeZona = computed(() => opcionesZona(this.zonas()));
  protected readonly labor = signal<Labor | null>(null);
  protected readonly noExiste = signal(false);
  protected readonly cargando = computed(() => !!this.id() && !this.labor() && !this.noExiste());
  protected readonly fotos = signal<Foto[]>([]);
  protected readonly nuevas = signal<{ id: string; blob: Blob; url: string }[]>([]);
  protected readonly preparando = signal(false);
  protected readonly guardando = signal(false);
  private quitadas: Foto[] = [];

  private readonly precios = inject(Precios);
  protected readonly ajustes = inject(AjustesFinca);
  private readonly todasLasMaquinas = enVivo((bd) => bd.maquinas.toArray(), []);
  protected readonly maquinas = computed(() =>
    this.todasLasMaquinas().filter((m) => !m.borrado_en || m.id === this.labor()?.maquina_id),
  );

  protected readonly opcionesDeMaquina = computed<Opcion[]>(() => [
    { valor: null, nombre: 'Ninguna' },
    ...this.maquinas().map((m) => ({ valor: m.id, nombre: m.nombre })),
  ]);

  protected readonly formulario = new FormGroup({
    tipo: new FormControl<TipoLabor | null>(null, Validators.required),
    fecha: new FormControl(hoy(), { nonNullable: true, validators: Validators.required }),
    zona_id: new FormControl<string | null>(null),
    apero: new FormControl<Apero | null>(null),
    horas: new FormControl<number | null>(null, [Validators.min(0.02), Validators.max(1000)]),
    hora: new FormControl<string | null>(null),
    agua_m3: new FormControl<number | null>(null, [Validators.min(0), Validators.max(999_999)]),
    maquina_id: new FormControl<string | null>(null),
    coste: new FormControl<number | null>(null, [Validators.min(0), Validators.max(9_999_999)]),
    nota: new FormControl('', { nonNullable: true, validators: Validators.maxLength(5000) }),
  });

  private readonly valores = toSignal(
    this.formulario.valueChanges.pipe(map(() => this.formulario.getRawValue())),
    { initialValue: this.formulario.getRawValue() },
  );
  /** Lo que saldría con la bomba y el caudal de los ajustes. */
  protected readonly calculado = computed(() => {
    const { fecha, hora, horas } = this.valores();
    const { bomba_kw, caudal_m3h } = this.ajustes.valor();
    const coste =
      fecha && hora && horas
        ? costeRiego(this.precios.porDia(), fecha, hora, horas * 60, bomba_kw)
        : null;
    return {
      agua: caudal_m3h && horas ? Math.round(caudal_m3h * horas * 1000) / 1000 : null,
      coste: coste === null ? null : Math.round(coste * 100) / 100,
    };
  });

  constructor() {
    // El permiso se lee de la base local y puede llegar después de abrir la pantalla.
    effect(() => {
      if (this.parcela.puedeEditar()) this.formulario.enable();
      else this.formulario.disable();
    });
    effect(() => {
      const { tipo, fecha } = this.valores();
      if (tipo === 'riego' && fecha && fecha <= hoy()) void this.precios.pedir(fecha);
    });
    // Mientras no se escriba a mano, el agua y el coste de un riego se calculan solos.
    effect(() => {
      const { agua, coste } = this.calculado();
      if (this.labor() || this.valores().tipo !== 'riego') return;
      const { agua_m3, coste: campo } = this.formulario.controls;
      if (!agua_m3.dirty && agua_m3.value !== agua) agua_m3.setValue(agua);
      if (!campo.dirty && campo.value !== coste) campo.setValue(coste);
    });
  }

  async ngOnInit(): Promise<void> {
    const id = this.id();
    const bd = this.sesion.bd();
    if (!id)
      this.formulario.patchValue({
        zona_id: this.zona() ?? this.zona_id() ?? null,
        tipo: this.tipo() ?? null,
        fecha: this.fecha() ?? hoy(),
        hora: this.hora() ?? null,
        horas: this.horas() ? Number(this.horas()) : null,
      });
    if (!id || !bd) return;
    const labor = await bd.labores.get(id);
    if (!labor || labor.borrado_en) {
      this.noExiste.set(true);
      return;
    }
    this.labor.set(labor);
    this.formulario.setValue({
      tipo: labor.tipo,
      fecha: labor.fecha,
      zona_id: labor.zona_id ?? null,
      apero: labor.apero ?? null,
      horas: labor.duracion_min ? Math.round((labor.duracion_min / 60) * 100) / 100 : null,
      coste: labor.coste ?? null,
      hora: labor.hora ?? null,
      agua_m3: labor.agua_m3 ?? null,
      maquina_id: labor.maquina_id ?? null,
      nota: labor.nota,
    });
    this.fotos.set(
      (await bd.fotos.where('labor_id').equals(id).toArray()).filter((f) => !f.borrado_en),
    );
  }

  ngOnDestroy(): void {
    for (const n of this.nuevas()) URL.revokeObjectURL(n.url);
  }

  cambiosSinGuardar(): boolean {
    return (
      !this.guardando() &&
      (this.formulario.dirty || !!this.nuevas().length || !!this.quitadas.length)
    );
  }

  protected async anadirFotos(entrada: HTMLInputElement): Promise<void> {
    const archivos = [...(entrada.files ?? [])];
    entrada.value = '';
    this.preparando.set(true);
    for (const archivo of archivos) {
      try {
        const blob = await comprimir(archivo);
        const nueva = { id: crypto.randomUUID(), blob, url: URL.createObjectURL(blob) };
        this.nuevas.update((n) => [...n, nueva]);
      } catch {
        this.ui.error('No se ha podido leer una de las fotos');
      }
    }
    this.preparando.set(false);
  }

  protected quitarNueva(id: string): void {
    const foto = this.nuevas().find((n) => n.id === id);
    if (foto) URL.revokeObjectURL(foto.url);
    this.nuevas.update((n) => n.filter((x) => x.id !== id));
  }

  protected quitar(foto: Foto): void {
    this.quitadas.push(foto);
    this.fotos.update((f) => f.filter((x) => x.id !== foto.id));
  }

  protected async guardar(): Promise<void> {
    const bd = this.sesion.bd();
    const parcela_id = this.labor()?.parcela_id ?? this.parcela.parcela()?.id;
    if (!bd || !parcela_id || this.guardando() || !todoBien(this.formulario, this.ui)) return;
    this.guardando.set(true);
    const ahora = new Date().toISOString();
    const { tipo, fecha, zona_id, apero, horas, coste, nota, hora, agua_m3, maquina_id } =
      this.formulario.getRawValue();
    const labor: Labor = {
      ...(this.labor() ?? {
        id: crypto.randomUUID(),
        parcela_id,
        creado_en: ahora,
        borrado_en: null,
      }),
      tipo: tipo!,
      fecha,
      zona_id,
      apero: tipo === 'tractor' ? apero : null,
      duracion_min: horas ? Math.round(horas * 60) : null,
      coste: coste == null ? null : Math.round(coste * 100) / 100,
      nota: nota.trim(),
      hora: tipo === 'riego' ? hora || null : null,
      agua_m3: tipo === 'riego' ? agua_m3 : null,
      maquina_id,
    };
    try {
      await bd.guardar(
        [
          { tabla: 'labores', fila: labor },
          ...this.nuevas().map((n) => ({
            tabla: 'fotos' as const,
            fila: { id: n.id, parcela_id, labor_id: labor.id, creado_en: ahora, borrado_en: null },
          })),
          ...this.quitadas.map((f) => ({
            tabla: 'fotos' as const,
            fila: { ...f, borrado_en: ahora },
          })),
        ],
        this.nuevas().map(({ id, blob }) => ({ id, blob })),
      );
      this.volver();
      this.ui.exito(this.labor() ? 'Labor guardada' : 'Labor apuntada');
    } catch {
      this.guardando.set(false);
      this.ui.error('No se ha guardado. Revisa si queda espacio en el móvil.');
    }
  }

  /** A la ficha de la zona o al riego si se vino de ellos; si no, a la lista. */
  protected readonly volver = (): void => {
    if (this.zona()) void this.router.navigate(['/zonas', this.zona()]);
    else if (this.tipo() === 'riego') void this.router.navigateByUrl('/agua');
    else void this.router.navigateByUrl('/');
  };

  protected async borrar(): Promise<void> {
    const bd = this.sesion.bd();
    const labor = this.labor();
    if (!bd || !labor) return;
    const si = await this.ui.confirmar({
      titulo: '¿Borrar esta labor?',
      texto: 'Se borrará también en los demás móviles.',
      aceptar: 'Borrar',
      peligro: true,
    });
    if (!si) return;
    this.guardando.set(true);
    await bd.guardar([
      { tabla: 'labores', fila: { ...labor, borrado_en: new Date().toISOString() } },
    ]);
    await this.router.navigateByUrl('/');
    this.ui.exito('Labor borrada', {
      texto: 'Deshacer',
      hacer: () => bd.guardar([{ tabla: 'labores', fila: labor }]),
    });
  }
}
