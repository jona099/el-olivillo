import {
  Component,
  type ElementRef,
  type OnDestroy,
  afterNextRender,
  computed,
  effect,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { Router, RouterLink } from '@angular/router';
import type { Polygon } from 'geojson';
import * as L from 'leaflet';
import '@geoman-io/leaflet-geoman-free';
import type { BdLocal, Forma } from '../core/bd-local';
import { Conexion } from '../core/conexion';
import { enVivo } from '../core/en-vivo';
import { caja, partes, puntosRotulo, superficie, textoSuperficie, unir } from '../core/geometria';
import { ZOOM_MAXIMO, guardarOrtofoto, tesela } from '../core/ortofoto';
import { ParcelaActiva } from '../core/parcela';
import { Sesion } from '../core/sesion';
import { Cabecera } from '../ui/cabecera';
import { Esqueleto } from '../ui/esqueleto';
import { type Fila, ListaFilas } from '../ui/filas';
import { Interfaz } from '../ui/interfaz';
import { Ocupado } from '../ui/ocupado';
import { TIPO_ZONA } from '../zonas/tipos';

/** Ortofoto que tira primero de lo guardado en el móvil. */
class Ortofoto extends L.GridLayer {
  constructor(private readonly bd: BdLocal) {
    super({
      maxNativeZoom: ZOOM_MAXIMO,
      maxZoom: 22,
      attribution: 'Ortofoto PNOA © Instituto Geográfico Nacional',
    });
  }

  protected override createTile(c: L.Coords, listo: L.DoneCallback): HTMLElement {
    const imagen = document.createElement('img');
    imagen.alt = '';
    tesela(this.bd, `${c.z}/${c.x}/${c.y}`).then(
      (blob) => {
        const url = URL.createObjectURL(blob);
        imagen.onload = () => {
          URL.revokeObjectURL(url);
          listo(undefined, imagen);
        };
        imagen.src = url;
      },
      (e: Error) => listo(e, imagen),
    );
    return imagen;
  }
}

@Component({
  selector: 'app-plano',
  imports: [RouterLink, MatButtonModule, MatIconModule, Cabecera, Esqueleto, ListaFilas, Ocupado],
  templateUrl: './plano.html',
  styleUrl: './plano.scss',
})
export class Plano implements OnDestroy {
  /** ?editar=id de zona, =nueva para dibujar una zona o =perimetro para el contorno de la finca. */
  readonly editar = input<string>();

  private readonly sesion = inject(Sesion);
  private readonly router = inject(Router);
  private readonly ui = inject(Interfaz);
  private readonly conexion = inject(Conexion);
  protected readonly parcela = inject(ParcelaActiva);
  protected readonly tipos = TIPO_ZONA;
  protected readonly textoSuperficie = textoSuperficie;

  private readonly todasLasZonas = enVivo((bd) => bd.zonas.toArray(), undefined);
  protected readonly zonas = computed(() =>
    this.todasLasZonas()
      ?.filter((z) => !z.borrado_en)
      .sort((a, b) => a.nombre.localeCompare(b.nombre)),
  );
  protected readonly filas = computed<Fila[]>(() =>
    (this.zonas() ?? []).map((z) => ({
      id: z.id,
      enlace: ['/zonas', z.id],
      color: TIPO_ZONA[z.tipo].color,
      titulo: z.nombre,
      linea: textoSuperficie(z.superficie_m2),
    })),
  );
  private readonly todosLosRecintos = enVivo((bd) => bd.recintos.toArray(), undefined);
  private readonly recintos = computed(() => this.todosLosRecintos()?.filter((r) => !r.borrado_en));
  protected readonly perimetro = computed(() => this.recintos()?.find((r) => !r.referencia));
  /** Lo que mide la finca: su perímetro real o, si no está dibujado, lo que diga el Catastro. */
  protected readonly superficieTotal = computed(
    () =>
      this.perimetro()?.superficie_m2 ??
      this.recintos()?.reduce((s, r) => s + r.superficie_m2, 0) ??
      0,
  );
  protected readonly enlaceGoogle = computed(() => {
    const c = caja((this.recintos() ?? []).map((r) => r.geometria));
    return (
      c && `https://www.google.com/maps?t=k&q=${(c.norte + c.sur) / 2},${(c.este + c.oeste) / 2}`
    );
  });
  protected readonly dibujado = signal(0);
  protected readonly dibujando = signal(false);
  protected readonly ubicando = signal(false);
  /** Ya hay foto aérea que ver. */
  protected readonly cargado = signal(false);

  private readonly lienzo = viewChild.required<ElementRef<HTMLElement>>('lienzo');
  private readonly mapa = signal<L.Map | null>(null);
  private readonly catastro = L.featureGroup();
  private readonly capas = L.featureGroup();
  private readonly borrador = L.featureGroup();
  private posicion: L.LayerGroup | null = null;
  private encuadrado = false;

  constructor() {
    afterNextRender(() => this.crearMapa());
    effect(() => this.pintar());
    effect(() => this.prepararEdicion());
    effect(() => {
      const bd = this.sesion.bd();
      const recintos = this.recintos();
      const zona = caja((recintos ?? []).map((r) => r.geometria));
      if (!bd || !zona || !this.conexion.enLinea()) return;
      // Si falla a medias, lo que falte se baja la próxima vez.
      guardarOrtofoto(bd, zona).catch(() => undefined);
    });
  }

  ngOnDestroy(): void {
    this.mapa()?.remove();
  }

  private crearMapa(): void {
    const bd = this.sesion.bd();
    if (!bd) return;
    const mapa = L.map(this.lienzo().nativeElement, { maxZoom: 22 }).setView([39.4, -3.3], 7);
    mapa.attributionControl.setPrefix(false);
    mapa.pm.setLang('es');
    new Ortofoto(bd).once('load', () => this.cargado.set(true)).addTo(mapa);
    this.capas.addTo(mapa);
    this.borrador.addTo(mapa);
    const lineas = L.tileLayer.wms('https://ovc.catastro.meh.es/Cartografia/WMS/ServidorWMS.aspx', {
      layers: 'Catastro',
      format: 'image/png',
      transparent: true,
      maxZoom: 22,
      attribution: 'Dirección General del Catastro',
    });
    L.control
      .layers(undefined, { 'Parcelas del Catastro': this.catastro, 'Mapa del Catastro': lineas })
      .addTo(mapa);
    mapa.on('pm:drawstart', () => this.dibujando.set(true));
    mapa.on('pm:drawend', () => this.dibujando.set(false));
    mapa.on('pm:create', ({ layer }) => {
      this.borrador.addLayer(layer);
      this.vigilarBorrador(layer);
      this.ajustables();
      this.medir();
    });
    mapa.on('locationfound', (e) => {
      this.ubicando.set(false);
      this.posicion?.remove();
      this.posicion = L.layerGroup([
        L.circle(e.latlng, { radius: e.accuracy, weight: 1, interactive: false }),
        L.circleMarker(e.latlng, {
          radius: 7,
          color: '#fff',
          fillColor: '#1a73e8',
          fillOpacity: 1,
          interactive: false,
        }),
      ]).addTo(mapa);
      mapa.setView(e.latlng, Math.max(mapa.getZoom(), 18));
    });
    mapa.on('locationerror', () => {
      this.ubicando.set(false);
      this.ui.error('No se ha podido obtener tu ubicación');
    });
    this.mapa.set(mapa);
  }

  private pintar(): void {
    const mapa = this.mapa();
    const zonas = this.zonas();
    const recintos = this.recintos();
    if (!mapa || !zonas || !recintos) return;
    const editando = this.editar();
    this.capas.clearLayers();
    this.catastro.clearLayers();
    for (const r of recintos) {
      if (r.referencia)
        L.geoJSON(r.geometria, {
          style: { color: '#ff4dff', weight: 2, dashArray: '6 6', fill: false },
          interactive: false,
          pmIgnore: true,
        }).addTo(this.catastro);
      else if (editando !== 'perimetro')
        L.geoJSON(r.geometria, {
          style: { color: '#fff', weight: 3, fill: false },
          interactive: false,
        }).addTo(this.capas);
    }
    const limites = caja([...recintos, ...zonas].map((x) => x.geometria));
    if (limites && !this.encuadrado) {
      this.encuadrado = true;
      mapa.fitBounds(
        [
          [limites.sur, limites.oeste],
          [limites.norte, limites.este],
        ],
        { padding: [16, 16], maxZoom: 20 },
      );
    }
    const rotulos: L.Point[] = [];
    for (const z of zonas) {
      if (z.id === editando) continue;
      const capa = L.geoJSON(z.geometria, {
        style: { color: TIPO_ZONA[z.tipo].color, weight: 2, fillOpacity: 0.25 },
        interactive: !editando,
      }).addTo(this.capas);
      const sitios = puntosRotulo(z.geometria).map(([lon, lat]) => L.latLng(lat, lon));
      const libre = (p: L.LatLng) => {
        const { x, y } = mapa.latLngToLayerPoint(p);
        return rotulos.every((r) => Math.abs(r.x - x) > 90 || Math.abs(r.y - y) > 18);
      };
      const sitio = sitios.find(libre) ?? sitios[0];
      rotulos.push(mapa.latLngToLayerPoint(sitio));
      L.tooltip({
        permanent: true,
        direction: 'center',
        className: 'nombre-zona',
        interactive: false,
      })
        .setLatLng(sitio)
        .setContent(document.createTextNode(z.nombre) as unknown as HTMLElement)
        .addTo(this.capas);
      if (!editando) capa.on('click', () => void this.router.navigate(['/zonas', z.id]));
    }
    // Sin perímetro dibujado, el Catastro es la única referencia y se enseña de entrada.
    if (!this.perimetro() && recintos.length) this.catastro.addTo(mapa);
  }

  private prepararEdicion(): void {
    const mapa = this.mapa();
    const editando = this.editar();
    const listo = this.zonas() && this.recintos();
    if (!mapa || !listo) return;
    if (this.enEdicion === editando) return;
    this.enEdicion = editando;
    mapa.pm.disableDraw();
    this.borrador.clearLayers();
    this.medir();
    if (!editando) return;
    const forma =
      editando === 'perimetro'
        ? this.perimetro()?.geometria
        : this.zonas()?.find((z) => z.id === editando)?.geometria;
    if (!forma) {
      this.dibujar();
      return;
    }
    // Cada parte por separado, para poder mover o quitar una sin tocar las demás.
    for (const coordinates of partes(forma))
      L.geoJSON({ type: 'Polygon', coordinates } as Polygon).eachLayer((capa) => {
        this.borrador.addLayer(capa);
        this.vigilarBorrador(capa);
      });
    this.ajustables();
    this.medir();
  }
  private enEdicion: string | undefined;

  private ajustables(): void {
    for (const capa of this.borrador.getLayers())
      (capa as L.Polygon).pm.enable({ allowSelfIntersection: false });
  }

  private vigilarBorrador(capa: L.Layer): void {
    capa.on('pm:edit', () => this.medir());
  }

  private formaBorrador(): Forma | null {
    const poligonos = this.borrador
      .getLayers()
      .map((c) => (c as L.Polygon).toGeoJSON(7).geometry as Polygon);
    return poligonos.length ? unir(poligonos) : null;
  }

  private medir(): void {
    const forma = this.formaBorrador();
    this.dibujado.set(forma ? superficie(forma) : 0);
  }

  protected dibujar(): void {
    this.lienzo().nativeElement.scrollIntoView({ block: 'center' });
    this.borrador.getLayers().forEach((c) => (c as L.Polygon).pm.disable());
    this.mapa()?.pm.enableDraw('Polygon', {
      snappable: true,
      allowSelfIntersection: false,
      templineStyle: { color: '#fff' },
      hintlineStyle: { color: '#fff', dashArray: '5 5' },
      pathOptions: { color: '#fff' },
    });
  }

  protected empezarDeNuevo(): void {
    this.borrador.clearLayers();
    this.medir();
    this.dibujar();
  }

  protected ubicar(): void {
    this.ubicando.set(true);
    this.mapa()?.locate({ enableHighAccuracy: true, timeout: 15000 });
  }

  protected async guardarForma(): Promise<void> {
    const bd = this.sesion.bd();
    const parcela_id = this.parcela.parcela()?.id;
    const editando = this.editar();
    const geometria = this.formaBorrador();
    if (!bd || !parcela_id || !geometria) return;
    const superficie_m2 = Math.round(superficie(geometria) * 10) / 10;
    if (superficie_m2 <= 0) return;
    if (editando === 'nueva') {
      await this.router.navigate(['/zonas/nueva'], { state: { geometria, superficie_m2 } });
      return;
    }
    if (editando === 'perimetro') {
      const fila = this.perimetro() ?? {
        id: crypto.randomUUID(),
        parcela_id,
        referencia: null,
        creado_en: new Date().toISOString(),
        borrado_en: null,
      };
      await bd.guardar([{ tabla: 'recintos', fila: { ...fila, geometria, superficie_m2 } }]);
      await this.router.navigateByUrl('/plano');
      this.ui.exito('Perímetro guardado');
      return;
    }
    const zona = this.zonas()?.find((z) => z.id === editando);
    if (!zona) return;
    await bd.guardar([{ tabla: 'zonas', fila: { ...zona, geometria, superficie_m2 } }]);
    await this.router.navigate(['/zonas', zona.id]);
    this.ui.exito('Forma guardada');
  }

  protected cancelar(): void {
    const e = this.editar();
    void this.router.navigate(e === 'nueva' || e === 'perimetro' ? ['/plano'] : ['/zonas', e]);
  }
}
