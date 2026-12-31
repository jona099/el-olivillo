import {
  Component,
  type OnInit,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
} from '@angular/core';
import { ReactiveFormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { Router, RouterLink } from '@angular/router';
import { confirmar, estados, finPlazo } from '../calculos/cuaderno';
import { existencias } from '../calculos/inventario';
import type { Tratamiento } from '../core/bd-local';
import { enVivo } from '../core/en-vivo';
import { fechaCorta, hoy } from '../core/fechas';
import { numero } from '../core/formato';
import { ParcelaActiva } from '../core/parcela';
import { Sesion } from '../core/sesion';
import { type Campo, Campos, type Valores, crearGrupo, leerGrupo } from '../fichas/campos';
import { Cabecera } from '../ui/cabecera';
import { Esqueleto } from '../ui/esqueleto';
import { todoBien } from '../ui/formularios';
import { Interfaz } from '../ui/interfaz';
import { Ocupado } from '../ui/ocupado';
import type { ConCambios } from '../ui/transiciones';
import { Vacio } from '../ui/vacio';

const POR_HECTAREA: Record<string, string> = { l: 'l/ha', kg: 'kg/ha' };

@Component({
  selector: 'app-tratamiento',
  imports: [
    ReactiveFormsModule,
    RouterLink,
    MatButtonModule,
    MatIconModule,
    Cabecera,
    Campos,
    Esqueleto,
    Ocupado,
    Vacio,
  ],
  templateUrl: './tratamiento.html',
  styleUrl: './tratamiento.scss',
})
export class PantallaTratamiento implements OnInit, ConCambios {
  readonly id = input<string>();
  /** Tratamiento confirmado que se corrige con este. */
  readonly rectifica = input<string>();

  private readonly sesion = inject(Sesion);
  private readonly router = inject(Router);
  private readonly ui = inject(Interfaz);
  protected readonly parcela = inject(ParcelaActiva);
  protected readonly fechaCorta = fechaCorta;

  private readonly datos = enVivo(
    async (bd) => ({
      zonas: await bd.zonas.toArray(),
      articulos: await bd.articulos.toArray(),
      quedan: existencias(await bd.stock_movimientos.toArray()),
      todos: await bd.tratamientos.toArray(),
    }),
    undefined,
  );
  protected readonly noExiste = signal(false);
  protected readonly borrador = signal<Tratamiento | null>(null);
  protected readonly original = signal<Tratamiento | null>(null);
  protected readonly guardando = signal(false);
  protected readonly grupo = signal<ReturnType<typeof crearGrupo> | null>(null);

  /** El confirmado, siempre al día con la base local. */
  protected readonly cerrado = computed(() =>
    this.datos()?.todos.find((t) => t.id === this.id() && t.confirmado_en),
  );
  protected readonly estado = computed(() => {
    const t = this.cerrado();
    return t && estados(this.datos()!.todos).get(t.id);
  });
  protected readonly correccion = computed(() =>
    this.datos()?.todos.find((t) => t.rectifica_id === this.id() && !t.borrado_en),
  );
  protected readonly cargando = computed(
    () => !this.datos() || (!this.grupo() && !this.noExiste() && !this.cerrado()),
  );

  protected readonly campos = computed<Campo[]>(() => {
    const d = this.datos();
    const articulos = (d?.articulos ?? []).filter(
      (a) => a.tipo === 'fitosanitario' && (!a.borrado_en || a.id === this.borrador()?.articulo_id),
    );
    const elegido = (v: Valores) => articulos.find((a) => a.id === v['articulo_id']);
    return [
      {
        clave: 'motivo',
        etiqueta: 'Por qué se corrige',
        tipo: 'texto' as const,
        icono: 'editar',
        bloque: 'La corrección',
        obligatorio: !!this.original(),
        si: () => !!this.original(),
      },
      {
        clave: 'fecha',
        etiqueta: 'Fecha',
        tipo: 'fecha',
        obligatorio: true,
        atajos: true,
        bloque: 'Cuándo y dónde',
      },
      { clave: 'zona_id', etiqueta: 'Zona', tipo: 'zona' },
      {
        clave: 'superficie_ha',
        etiqueta: 'Superficie tratada',
        tipo: 'numero',
        icono: 'superficie',
        ayuda: 'Al elegir zona se rellena con lo que mide',
        obligatorio: true,
        min: 0.0001,
        max: 9999,
        sufijo: 'ha',
      },
      { clave: 'hora', etiqueta: 'Hora', tipo: 'hora' },
      {
        clave: 'cultivo',
        etiqueta: 'Cultivo',
        tipo: 'texto',
        max: 100,
        obligatorio: true,
        icono: 'planta',
        bloque: 'Qué se trata',
      },
      {
        clave: 'plaga',
        etiqueta: 'Plaga, enfermedad o mala hierba',
        tipo: 'texto',
        obligatorio: true,
        icono: 'plaga',
      },
      ...(articulos.length
        ? [
            {
              clave: 'articulo_id',
              etiqueta: 'Del inventario',
              tipo: 'opciones' as const,
              icono: 'inventario',
              ayuda: 'Si lo eliges aquí, lo demás se rellena solo',
              bloque: 'Con qué',
              opciones: [
                { valor: null, nombre: 'Otro producto' },
                ...articulos.map((a) => ({
                  valor: a.id,
                  nombre: `${a.nombre} (quedan ${numero(d?.quedan.get(a.id) ?? 0, 3)} ${a.unidad})`,
                })),
              ],
            },
          ]
        : []),
      {
        clave: 'producto',
        etiqueta: 'Producto',
        tipo: 'texto',
        obligatorio: true,
        icono: 'tratamiento',
        ...(articulos.length ? {} : { bloque: 'Con qué' }),
      },
      {
        clave: 'n_registro',
        etiqueta: 'Nº de registro',
        tipo: 'texto',
        max: 50,
        obligatorio: true,
        icono: 'registro',
        ejemplo: 'ES-00000',
        ayuda: 'Está en la etiqueta del envase',
      },
      {
        clave: 'dosis',
        etiqueta: 'Dosis',
        tipo: 'numero',
        icono: 'frasco',
        obligatorio: true,
        min: 0.0001,
        max: 99_999,
      },
      {
        clave: 'dosis_unidad',
        etiqueta: 'Dosis en',
        tipo: 'opciones',
        obligatorio: true,
        inicial: 'l/ha',
        opciones: ['l/ha', 'kg/ha', 'ml/l', 'g/l', '%'].map((u) => ({ valor: u, nombre: u })),
      },
      {
        clave: 'cantidad',
        etiqueta: 'Producto gastado',
        tipo: 'numero',
        icono: 'peso',
        min: 0.001,
        ayuda: 'Se descuenta del inventario al confirmar',
        si: (v) => !!elegido(v),
      },
      {
        clave: 'caldo_l',
        etiqueta: 'Caldo gastado',
        tipo: 'numero',
        icono: 'riego',
        min: 0.1,
        max: 99_999_999,
        sufijo: 'l',
      },
      {
        clave: 'plazo_dias',
        etiqueta: 'Plazo de seguridad',
        tipo: 'entero',
        icono: 'reloj',
        ayuda: 'Los días que hay que esperar para recoger',
        max: 1000,
        sufijo: 'días',
      },
      {
        clave: 'aplicador',
        etiqueta: 'Quién lo aplica',
        tipo: 'texto',
        obligatorio: true,
        icono: 'persona',
        bloque: 'Quién y cómo',
      },
      { clave: 'carne', etiqueta: 'Nº de carné', tipo: 'texto', max: 50, icono: 'carne' },
      {
        clave: 'equipo',
        etiqueta: 'Equipo',
        tipo: 'texto',
        icono: 'herramienta',
        ejemplo: 'Mochila, atomizador…',
        ayuda: 'Con su nº de registro, si lo tiene',
      },
      {
        clave: 'codigo_eppo',
        etiqueta: 'Código EPPO del cultivo',
        tipo: 'texto',
        max: 20,
        bloque: 'Si te lo piden',
        ejemplo: 'OLVEU en el olivo',
      },
      {
        clave: 'bbch',
        etiqueta: 'Estado del cultivo (BBCH)',
        tipo: 'texto',
        max: 20,
        ejemplo: '61, empieza la floración',
      },
      { clave: 'nota', etiqueta: 'Nota', tipo: 'nota' },
    ];
  });

  constructor() {
    effect(() => {
      const g = this.grupo();
      const puede = this.parcela.puedeEditar();
      untracked(() => (puede ? g?.enable() : g?.disable()));
    });
  }

  async ngOnInit(): Promise<void> {
    const bd = this.sesion.bd();
    if (!bd) return;
    const id = this.id();
    const previo = id ? await bd.tratamientos.get(id) : undefined;
    if (id && (!previo || previo.borrado_en)) return this.noExiste.set(true);
    if (previo?.confirmado_en) return;
    this.borrador.set(previo ?? null);
    const idOriginal = previo?.rectifica_id ?? this.rectifica();
    if (idOriginal) this.original.set((await bd.tratamientos.get(idOriginal)) ?? null);

    // Los campos dependen del inventario, que se lee aparte.
    const articulos = await bd.articulos.toArray();
    const campos = [...this.campos()];
    if (!campos.some((c) => c.clave === 'articulo_id'))
      campos.push({ clave: 'articulo_id', etiqueta: '', tipo: 'opciones' });
    const g = crearGrupo(campos);
    const base = previo ?? this.original();
    if (base) {
      g.patchValue({ ...(base as unknown as Valores), motivo: previo?.motivo ?? '' });
    } else {
      // Quien aplica y con qué suele ser lo mismo que la última vez.
      const ultimo = (await bd.tratamientos.orderBy('fecha').reverse().toArray()).find(
        (t) => !t.borrado_en,
      );
      g.patchValue({
        fecha: hoy(),
        aplicador: ultimo?.aplicador ?? '',
        carne: ultimo?.carne ?? '',
        equipo: ultimo?.equipo ?? '',
      });
    }
    const zonas = await bd.zonas.toArray();
    const { zona_id, articulo_id, dosis, dosis_unidad, superficie_ha, cantidad } = g.controls;
    zona_id.valueChanges.subscribe((z) => {
      const zona = zonas.find((x) => x.id === z);
      if (!zona) return;
      if (!g.controls['superficie_ha'].dirty)
        superficie_ha.setValue(Math.round(zona.superficie_m2) / 10_000);
      if (!g.controls['cultivo'].dirty && zona.cultivo)
        g.controls['cultivo'].setValue(zona.cultivo);
    });
    articulo_id.valueChanges.subscribe((x) => {
      const a = articulos.find((y) => y.id === x);
      if (!a) return;
      g.patchValue({
        producto: a.nombre,
        n_registro: a.n_registro,
        plazo_dias: a.plazo_dias,
        ...(POR_HECTAREA[a.unidad] ? { dosis_unidad: POR_HECTAREA[a.unidad] } : {}),
      });
    });
    const calcular = () => {
      const a = articulos.find((y) => y.id === articulo_id.value);
      if (!a || cantidad.dirty || POR_HECTAREA[a.unidad] !== dosis_unidad.value) return;
      const n = Number(dosis.value) * Number(superficie_ha.value);
      cantidad.setValue(n ? Math.round(n * 1000) / 1000 : null);
    };
    for (const c of [articulo_id, dosis, dosis_unidad, superficie_ha])
      c.valueChanges.subscribe(calcular);
    this.grupo.set(g);
  }

  cambiosSinGuardar(): boolean {
    return !this.guardando() && !!this.grupo()?.dirty;
  }

  private leer(): Tratamiento | null {
    const g = this.grupo();
    const previo = this.borrador();
    const parcela_id = previo?.parcela_id ?? this.parcela.parcela()?.id;
    if (!g || !parcela_id) return null;
    if (!todoBien(g, this.ui)) return null;
    const v = leerGrupo(this.campos(), g);
    return {
      articulo_id: null,
      eficacia: null,
      confirmado_en: null,
      anula: false,
      rectifica_id: this.original()?.id ?? null,
      ...(previo ?? {
        id: crypto.randomUUID(),
        parcela_id,
        creado_en: new Date().toISOString(),
        borrado_en: null,
      }),
      ...v,
    } as unknown as Tratamiento;
  }

  protected async guardar(cerrar: boolean): Promise<void> {
    const bd = this.sesion.bd();
    const t = this.leer();
    if (!bd || !t || this.guardando()) return;
    if (
      cerrar &&
      !(await this.ui.confirmar({
        titulo: '¿Confirmar el tratamiento?',
        texto:
          'Después no se podrá cambiar ni borrar, solo rectificar, y la corrección quedará a la vista en el cuaderno.',
        aceptar: 'Confirmar',
      }))
    )
      return;
    this.guardando.set(true);
    try {
      if (cerrar) await confirmar(bd, t);
      else await bd.guardar([{ tabla: 'tratamientos', fila: t }]);
      await this.router.navigateByUrl('/cuaderno');
      this.ui.exito(cerrar ? 'Tratamiento confirmado' : 'Guardado sin confirmar');
    } catch {
      this.guardando.set(false);
      this.ui.error('No se ha guardado. Revisa si queda espacio en el móvil.');
    }
  }

  protected async borrar(): Promise<void> {
    const bd = this.sesion.bd();
    const t = this.borrador();
    if (!bd || !t) return;
    const si = await this.ui.confirmar({
      titulo: '¿Borrar este tratamiento?',
      texto: 'Todavía no está confirmado, así que no deja rastro en el cuaderno.',
      aceptar: 'Borrar',
      peligro: true,
    });
    if (!si) return;
    this.guardando.set(true);
    await bd.guardar([
      { tabla: 'tratamientos', fila: { ...t, borrado_en: new Date().toISOString() } },
    ]);
    await this.router.navigateByUrl('/cuaderno');
    this.ui.exito('Borrado', {
      texto: 'Deshacer',
      hacer: () => bd.guardar([{ tabla: 'tratamientos', fila: t }]),
    });
  }

  // ─── Ya confirmado ───
  protected readonly ficha = computed(() => {
    const t = this.cerrado();
    if (!t) return [];
    const fin = finPlazo(t);
    const filas: [string, string | null | undefined | false][] = [
      ['Motivo de la corrección', t.motivo],
      ['Fecha', fechaCorta(t.fecha) + (t.hora ? `, ${t.hora}` : '')],
      ['Zona', this.datos()?.zonas.find((z) => z.id === t.zona_id)?.nombre ?? 'Toda la finca'],
      ['Superficie', `${numero(t.superficie_ha, 4)} ha`],
      [
        'Cultivo',
        [t.cultivo, t.codigo_eppo, t.bbch && `BBCH ${t.bbch}`].filter(Boolean).join(' · '),
      ],
      ['Plaga', t.plaga],
      ['Producto', t.producto],
      ['Nº de registro', t.n_registro],
      ['Dosis', `${numero(t.dosis, 4)} ${t.dosis_unidad}`],
      ['Producto gastado', t.cantidad != null && numero(t.cantidad, 3)],
      ['Caldo', t.caldo_l != null && `${numero(t.caldo_l, 1)} l`],
      ['Plazo de seguridad', fin && `${t.plazo_dias} días, hasta el ${fechaCorta(fin)}`],
      ['Aplicador', t.aplicador + (t.carne ? ` · carné ${t.carne}` : '')],
      ['Equipo', t.equipo],
      ['Nota', t.nota],
    ];
    return filas.filter((f): f is [string, string] => !!f[1]);
  });
  protected readonly eficacias = [
    ['buena', 'Buena'],
    ['regular', 'Regular'],
    ['mala', 'Mala'],
  ] as const;

  protected async ponerEficacia(eficacia: Tratamiento['eficacia']): Promise<void> {
    const t = this.cerrado();
    if (t && this.parcela.puedeEditar())
      await this.sesion.bd()?.guardar([{ tabla: 'tratamientos', fila: { ...t, eficacia } }]);
  }

  protected async anular(): Promise<void> {
    const bd = this.sesion.bd();
    const t = this.cerrado();
    if (!bd || !t) return;
    const si = await this.ui.confirmar({
      titulo: '¿Anular este tratamiento?',
      texto: 'Para cuando no se llegó a hacer. Seguirá en el cuaderno como anulado.',
      aceptar: 'Anular',
      peligro: true,
    });
    if (!si) return;
    await confirmar(bd, {
      ...t,
      id: crypto.randomUUID(),
      creado_en: new Date().toISOString(),
      creado_por: undefined,
      modificado_en: undefined,
      rectifica_id: t.id,
      motivo: 'No se llegó a hacer',
      anula: true,
      eficacia: null,
    });
    this.ui.exito('Tratamiento anulado');
  }
}
