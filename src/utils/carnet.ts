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

/**
 * Genera un PDF A4 listo para imprimir: frente y dorso uno al lado del otro,
 * a tamaño carnet (9 x 5 cm). Se recorta por la línea punteada y se dobla al medio.
 */
export async function descargarCarnetPdf(frente: string, nombreArchivo: string, titulo: string): Promise<void> {
  const { jsPDF } = await import('jspdf');
  const dorso = await aDataUrl('/carnet/dorso.jpg');
  const pdf = new jsPDF({ unit: 'mm', format: 'a4' });
  const w = 90;
  const h = (w * 756) / 1344; // 50.6 mm
  const x = (210 - w * 2) / 2;
  const y = 30;

  pdf.setFontSize(12);
  pdf.text(titulo, 105, 16, { align: 'center' });
  pdf.setFontSize(9);
  pdf.setTextColor(110);
  pdf.text('Recortá por la línea punteada exterior y doblá por la línea del medio.', 105, 22, { align: 'center' });

  pdf.addImage(frente, 'JPEG', x, y, w, h);
  pdf.addImage(dorso, 'JPEG', x + w, y, w, h);

  pdf.setDrawColor(120);
  pdf.setLineWidth(0.2);
  pdf.setLineDashPattern([1.5, 1.5], 0);
  pdf.rect(x, y, w * 2, h);
  pdf.line(x + w, y - 3, x + w, y + h + 3);
  pdf.setLineDashPattern([], 0);
  pdf.text('FRENTE', x + w / 2, y + h + 6, { align: 'center' });
  pdf.text('DORSO', x + w + w / 2, y + h + 6, { align: 'center' });

  pdf.save(`${nombreArchivo}.pdf`);
}

/**
 * Varios carnets en A4: 4 por hoja (frente y dorso juntos en cada fila).
 * Cada fila se recorta por la línea punteada y se dobla al medio.
 */
export async function descargarCarnetsPdf(
  carnets: { frente: string; etiqueta: string }[],
  nombreArchivo: string,
  onProgreso?: (hechos: number) => void
): Promise<void> {
  const { jsPDF } = await import('jspdf');
  const dorso = await aDataUrl('/carnet/dorso.jpg');
  const pdf = new jsPDF({ unit: 'mm', format: 'a4' });
  const w = 90;
  const h = (w * 756) / 1344; // 50.6 mm
  const x = (210 - w * 2) / 2;
  const porHoja = 4;
  const paso = 68; // alto de cada fila con espacio para recortar
  const yInicial = 16;

  carnets.forEach((c, i) => {
    const pos = i % porHoja;
    if (i > 0 && pos === 0) pdf.addPage();
    const y = yInicial + pos * paso;
    pdf.addImage(c.frente, 'JPEG', x, y, w, h);
    pdf.addImage(dorso, 'JPEG', x + w, y, w, h);
    pdf.setDrawColor(120);
    pdf.setLineWidth(0.2);
    pdf.setLineDashPattern([1.5, 1.5], 0);
    pdf.rect(x, y, w * 2, h);
    pdf.line(x + w, y - 2.5, x + w, y + h + 2.5);
    pdf.setLineDashPattern([], 0);
    pdf.setFontSize(8);
    pdf.setTextColor(120);
    pdf.text(c.etiqueta, x, y + h + 4.5);
    pdf.text('frente | dorso — doblar al medio', x + w * 2, y + h + 4.5, { align: 'right' });
    onProgreso?.(i + 1);
  });

  pdf.save(`${nombreArchivo}.pdf`);
}
