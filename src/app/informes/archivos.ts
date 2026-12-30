import type { Celda, Columna, Hoja } from './hojas';

/** Hoja de cálculo con una pestaña por hoja. La librería solo se carga al usarla. */
export async function excel(hojas: Hoja[]): Promise<Blob> {
  const { default: escribir } = await import('write-excel-file/universal-single-thread');
  return escribir(
    hojas.map((h) => ({
      sheet: h.nombre,
      stickyRowsCount: 1,
      columns: h.columnas.map((c) => ({ width: c.ancho })),
      data: [
        h.columnas.map((c) => ({ value: c.titulo, fontWeight: 'bold' as const })),
        ...h.filas.map((f) => f.map((v, i) => celdaExcel(v, h.columnas[i]))),
      ],
    })),
  ).toBlob();
}

function celdaExcel(v: Celda, { tipo }: Columna) {
  if (v === null || v === '') return null;
  if (tipo === 'fecha')
    return { type: Date, value: new Date(`${v}T00:00:00Z`), format: 'dd/mm/yyyy' };
  if (typeof v === 'number')
    return tipo === 'euros'
      ? { type: Number, value: v, format: '#,##0.00 "€"' }
      : { type: Number, value: v };
  return { type: String, value: v };
}

export interface Portada {
  titulo: string;
  lineas: string[];
}

const PRIMARIO: [number, number, number] = [75, 84, 48];

export async function pdf(hojas: Hoja[], portada: Portada): Promise<Blob> {
  const [{ jsPDF }, { autoTable }] = await Promise.all([
    import('jspdf'),
    import('jspdf-autotable'),
  ]);
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const margen = 10;
  doc.setProperties({ title: portada.titulo });
  doc.setFontSize(17).setTextColor(...PRIMARIO);
  doc.text(portada.titulo, margen, 16);
  doc.setFontSize(9.5).setTextColor(60);
  doc.text(portada.lineas, margen, 23);
  let y = 25 + portada.lineas.length * 4.6;
  for (const h of hojas) {
    if (hojas.length > 1) {
      if (y > 175) {
        doc.addPage();
        y = 14;
      }
      doc.setFontSize(12).setTextColor(...PRIMARIO);
      doc.text(h.nombre, margen, y + 4);
      y += 7;
    }
    const total = h.columnas.reduce((s, c) => s + c.ancho, 0);
    const util = doc.internal.pageSize.getWidth() - margen * 2;
    autoTable(doc, {
      startY: y,
      margin: { left: margen, right: margen, bottom: 14 },
      head: [h.columnas.map((c) => c.titulo)],
      body: h.filas.length
        ? h.filas.map((f) => f.map((v, i) => textoPdf(v, h.columnas[i])))
        : [[{ content: 'Sin datos', colSpan: h.columnas.length }]],
      styles: {
        fontSize: h.columnas.length > 12 ? 5.8 : 8,
        cellPadding: h.columnas.length > 12 ? 0.9 : 1.6,
        overflow: 'linebreak',
        lineColor: 215,
        lineWidth: 0.1,
      },
      headStyles: { fillColor: PRIMARIO },
      theme: 'grid',
      columnStyles: Object.fromEntries(
        h.columnas.map((c, i) => [
          i,
          {
            cellWidth: (c.ancho / total) * util,
            halign: c.tipo === 'numero' || c.tipo === 'euros' ? 'right' : 'left',
          },
        ]),
      ),
    });
    y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 6;
  }
  const paginas = doc.getNumberOfPages();
  for (let i = 1; i <= paginas; i++) {
    doc.setPage(i).setFontSize(8).setTextColor(110);
    doc.text(
      `Página ${i} de ${paginas}`,
      doc.internal.pageSize.getWidth() - margen,
      doc.internal.pageSize.getHeight() - 6,
      { align: 'right' },
    );
  }
  return doc.output('blob');
}

function textoPdf(v: Celda, { tipo }: Columna): string {
  if (v === null) return '';
  if (tipo === 'fecha') return String(v).split('-').reverse().join('/');
  if (typeof v !== 'number') return v;
  return v.toLocaleString('es-ES', {
    minimumFractionDigits: tipo === 'euros' ? 2 : 0,
    maximumFractionDigits: tipo === 'euros' ? 2 : 4,
  });
}

export function descargar(archivo: Blob, nombre: string): void {
  const url = URL.createObjectURL(archivo);
  const a = document.createElement('a');
  a.href = url;
  a.download = nombre;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
