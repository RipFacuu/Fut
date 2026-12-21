export interface DatosCarnet {
  escuela: string;
  apellido: string;
  nombre: string;
  fechaNacimiento: string; // yyyy-mm-dd
  dni: string;
  foto: Blob | string | null; // archivo local o URL
  pendiente?: boolean;
}

const cargarImagen = (src: string, cors = false) =>
  new Promise<HTMLImageElement>((ok, mal) => {
    const img = new Image();
    if (cors) img.crossOrigin = 'anonymous';
    img.onload = () => ok(img);
    img.onerror = () => mal(new Error('No se pudo cargar la imagen'));
    img.src = src;
  });

const redondeado = (ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) => {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
};

const textoAjustado = (ctx: CanvasRenderingContext2D, texto: string, x: number, y: number, maxAncho: number, tam: number) => {
  let t = tam;
  do {
    ctx.font = `800 ${t}px Arial, Helvetica, sans-serif`;
    t -= 1;
  } while (ctx.measureText(texto).width > maxAncho && t > 14);
  ctx.fillText(texto, x, y);
};

/** Dibuja el frente del carnet con los datos del jugador y devuelve una imagen JPEG (data URL). */
export async function generarFrenteCarnet(d: DatosCarnet): Promise<string> {
  const fondo = await cargarImagen('/carnet/frente.jpg');
  const canvas = document.createElement('canvas');
  canvas.width = fondo.naturalWidth; // 1344
  canvas.height = fondo.naturalHeight; // 756
  const ctx = canvas.getContext('2d')!;
  ctx.drawImage(fondo, 0, 0);

  // Foto
  if (d.foto) {
    let url = typeof d.foto === 'string' ? d.foto : URL.createObjectURL(d.foto);
    try {
      const foto = await cargarImagen(url, typeof d.foto === 'string');
      const [x, y, w, h] = [84, 344, 280, 360];
      const escala = Math.max(w / foto.naturalWidth, h / foto.naturalHeight);
      const sw = w / escala;
      const sh = h / escala;
      ctx.save();
      redondeado(ctx, x, y, w, h, 16);
      ctx.clip();
      ctx.drawImage(foto, (foto.naturalWidth - sw) / 2, (foto.naturalHeight - sh) / 3, sw, sh, x, y, w, h);
      ctx.restore();
      // Volver a dibujar las pelotitas de las esquinas encima de la foto
      for (const [cx, cy] of [
        [115, 371],
        [335, 676],
      ]) {
        ctx.save();
        ctx.beginPath();
        ctx.arc(cx, cy, 39, 0, Math.PI * 2);
        ctx.clip();
        ctx.drawImage(fondo, 0, 0);
        ctx.restore();
      }
    } catch {
      /* si la foto no carga, queda la silueta */
    } finally {
      if (typeof d.foto !== 'string') URL.revokeObjectURL(url);
      url = '';
    }
  }

  // Textos
  ctx.fillStyle = '#0b1f44';
  ctx.textBaseline = 'alphabetic';
  textoAjustado(ctx, d.escuela.toUpperCase(), 420, 452, 815, 34);
  textoAjustado(ctx, `${d.apellido}, ${d.nombre}`.toUpperCase(), 420, 578, 815, 34);

  // Fecha y DNI: tapamos los puntitos y escribimos encima
  const [anio, mes, dia] = d.fechaNacimiento.slice(0, 10).split('-');
  ctx.fillStyle = 'rgba(236, 241, 245, 0.96)';
  ctx.fillRect(618, 640, 208, 34);
  ctx.fillRect(986, 640, 256, 34);
  ctx.fillStyle = '#0b1f44';
  ctx.font = '800 30px Arial, Helvetica, sans-serif';
  ctx.fillText(`${dia} / ${mes} / ${anio}`, 626, 667);
  const dniFormato = d.dni.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  ctx.fillText(dniFormato, 996, 667);

  if (d.pendiente) {
    ctx.save();
    ctx.translate(1085, 398);
    ctx.rotate(-0.12);
    ctx.strokeStyle = 'rgba(220, 38, 38, 0.85)';
    ctx.fillStyle = 'rgba(220, 38, 38, 0.85)';
    ctx.lineWidth = 5;
    redondeado(ctx, -150, -30, 300, 60, 10);
    ctx.stroke();
    ctx.font = '900 22px Arial, Helvetica, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('PENDIENTE DE', 0, -5);
    ctx.fillText('APROBACIÓN', 0, 20);
    ctx.restore();
  }

  return canvas.toDataURL('image/jpeg', 0.92);
}

const aDataUrl = async (src: string) => {
  const blob = await (await fetch(src)).blob();
  return new Promise<string>((ok) => {
    const r = new FileReader();
    r.onload = () => ok(r.result as string);
    r.readAsDataURL(blob);
  });
};

// Medidas de impresión (mm): cada carnet ocupa 20 x 7 cm (frente 10 x 7 + dorso 10 x 7)
const CARNET_W = 200;
const CARNET_H = 70;
const LADO = CARNET_W / 2;
// Espacio vertical parejo: arriba, entre carnets y abajo queda la misma sangría.
// A4 = 297 mm; 4 carnets de 70 mm = 280 mm; sobran 17 mm repartidos en 5 espacios iguales (3,4 mm).
const POR_HOJA = 4;
const ESPACIO = (297 - POR_HOJA * CARNET_H) / (POR_HOJA + 1);
const MARGEN_SUP = ESPACIO;
const X0 = (210 - CARNET_W) / 2; // 5 mm a cada lado

function dibujarCarnet(pdf: import('jspdf').jsPDF, frente: string, dorso: string, y: number) {
  pdf.addImage(frente, 'JPEG', X0, y, LADO, CARNET_H);
  pdf.addImage(dorso, 'JPEG', X0 + LADO, y, LADO, CARNET_H);
  // Línea de doblez (punteada, finita)
  pdf.setDrawColor(255);
  pdf.setLineWidth(0.15);
  pdf.setLineDashPattern([1, 1.2], 0);
  pdf.line(X0 + LADO, y, X0 + LADO, y + CARNET_H);
  pdf.setLineDashPattern([], 0);
}

/**
 * PDF A4 con un carnet (20 x 7 cm) arriba de la hoja.
 * Se recorta y se dobla al medio.
 */
export async function descargarCarnetPdf(frente: string, nombreArchivo: string, _titulo?: string): Promise<void> {
  const { jsPDF } = await import('jspdf');
  const dorso = await aDataUrl('/carnet/dorso.jpg');
  const pdf = new jsPDF({ unit: 'mm', format: 'a4' });
  dibujarCarnet(pdf, frente, dorso, MARGEN_SUP);
  pdf.save(`${nombreArchivo}.pdf`);
}

/**
 * Varios carnets en A4: 4 por hoja, de 20 x 7 cm, con la misma sangría arriba, entre carnets y abajo.
 */
export async function descargarCarnetsPdf(
  carnets: { frente: string; etiqueta: string }[],
  nombreArchivo: string,
  onProgreso?: (hechos: number) => void
): Promise<void> {
  const { jsPDF } = await import('jspdf');
  const dorso = await aDataUrl('/carnet/dorso.jpg');
  const pdf = new jsPDF({ unit: 'mm', format: 'a4' });
  const porHoja = POR_HOJA;

  carnets.forEach((c, i) => {
    const pos = i % porHoja;
    if (i > 0 && pos === 0) pdf.addPage();
    const y = ESPACIO + pos * (CARNET_H + ESPACIO);
    dibujarCarnet(pdf, c.frente, dorso, y);
    onProgreso?.(i + 1);
  });

  pdf.save(`${nombreArchivo}.pdf`);
}
