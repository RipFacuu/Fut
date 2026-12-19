import { prepareZXingModule, readBarcodes } from 'zxing-wasm/reader';
import wasmUrl from 'zxing-wasm/reader/zxing_reader.wasm?url';

prepareZXingModule({
  overrides: {
    locateFile: (path: string, prefix: string) => (path.endsWith('.wasm') ? wasmUrl : prefix + path),
  },
});

export interface DatosDni {
  nombre: string;
  apellido: string;
  dni: string;
  fechaNacimiento: string; // yyyy-mm-dd
}

const capitalizar = (s: string) =>
  s
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .replace(/(^|[\s'-])(\p{L})/gu, (_m, sep: string, letra: string) => sep + letra.toUpperCase());

const aIso = (ddmmyyyy: string) => {
  const [d, m, a] = ddmmyyyy.split('/');
  return `${a}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
};

/** Interpreta el texto del código PDF417 del DNI argentino (formato nuevo y viejo). */
export function parsearDni(texto: string): DatosDni | null {
  const partes = texto.split('@').map((p) => p.trim());
  const esFecha = (s: string) => /^\d{1,2}\/\d{1,2}\/\d{4}$/.test(s);
  const esDni = (s: string) => /^\d{7,9}$/.test(s);

  let apellido = '';
  let nombre = '';
  let dni = '';
  let nacimiento = '';

  if (partes.length >= 8 && partes[0] !== '' && esDni(partes[4]) && esFecha(partes[6])) {
    // Formato actual: trámite@APELLIDO@NOMBRES@SEXO@DNI@EJEMPLAR@NACIMIENTO@EMISIÓN...
    [, apellido, nombre] = partes;
    dni = partes[4];
    nacimiento = partes[6];
  } else if (partes[0] === '' && partes.length >= 9 && esDni(partes[1])) {
    // Formato viejo: @DNI@EJEMPLAR@...@APELLIDO@NOMBRES@NACIONALIDAD@NACIMIENTO@SEXO...
    dni = partes[1];
    apellido = partes[4];
    nombre = partes[5];
    nacimiento = partes.find(esFecha) ?? '';
  } else {
    dni = partes.find(esDni) ?? '';
    nacimiento = partes.find(esFecha) ?? '';
    const textos = partes.filter((p) => /^[\p{L}\s'-]{2,}$/u.test(p) && p.length > 1);
    apellido = textos[0] ?? '';
    nombre = textos[1] ?? '';
  }

  if (!dni || !nacimiento || !apellido) return null;
  return { apellido: capitalizar(apellido), nombre: capitalizar(nombre), dni, fechaNacimiento: aIso(nacimiento) };
}

async function reducir(file: Blob, maxLado: number, calidad = 0.85): Promise<Blob> {
  const bmp = await createImageBitmap(file);
  const escala = Math.min(1, maxLado / Math.max(bmp.width, bmp.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bmp.width * escala);
  canvas.height = Math.round(bmp.height * escala);
  canvas.getContext('2d')!.drawImage(bmp, 0, 0, canvas.width, canvas.height);
  bmp.close();
  return new Promise((ok, mal) =>
    canvas.toBlob((b) => (b ? ok(b) : mal(new Error('No se pudo procesar la imagen'))), 'image/jpeg', calidad)
  );
}

export interface DatosLeidos extends Partial<DatosDni> {
  escuela?: string;
  origen: 'codigo' | 'texto' | 'manuscrito';
  /** Texto original del código del DNI (el servidor vuelve a leer los datos de acá) */
  codigo?: string;
}

// ---------- Lectura del texto (DNI digital, DNI nuevo, carnet del año pasado) ----------

const MESES: Record<string, string> = {
  ENE: '01', JAN: '01', FEB: '02', MAR: '03', ABR: '04', APR: '04', MAY: '05', JUN: '06',
  JUL: '07', AGO: '08', AUG: '08', SEP: '09', SET: '09', OCT: '10', NOV: '11', DIC: '12', DEC: '12',
};

const sinAcentos = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const limpiarNombre = (s: string) =>
  s.replace(/[^\p{L}\s'-]/gu, ' ').replace(/\s+/g, ' ').trim();

// En carnets y DNI los datos van en mayúsculas: se descarta el "ruido" en minúsculas que agrega la lectura
const soloMayusculas = (s: string) => {
  const palabras = s.split(/\s+/).filter(Boolean);
  const may = palabras.filter((p) => p === p.toUpperCase() || p === ',');
  return (may.length ? may : palabras).join(' ').replace(/\s+,/g, ',');
};

const PALABRAS_NO_NOMBRE = new Set(
  ('REPUBLICA ARGENTINA MERCOSUR OBRA SOCIAL PLAN CREDENCIAL AFILIADO AFILIADA TITULAR FAMILIAR SALUD MEDICINA PREPAGA ' +
    'CARNET LIGA PARTICIPANDO ESCUELAS ESCUELA FUTBOL INFANTIL TEMPORADA CLUB VALIDA VALIDO VENCE VENCIMIENTO HASTA DESDE ' +
    'OSDE SWISS MEDICAL GALENO IOSFA PAMI APROSS OSECAC OSPE SANCOR OMINT MEDIFE ACCORD PREVENCION FEDERADA DASPU DOCUMENTO ' +
    'NACIONAL IDENTIDAD REGISTRO PERSONAS NUMERO FECHA CATEGORIA OFICIAL CREDENCIAL PARTICIPANTE GRUPO EMERGENCIAS URGENCIAS')
    .split(' ')
);

/** Separa "APELLIDO, NOMBRE" (o "APELLIDO NOMBRE" / "NOMBRE APELLIDO") en apellido y nombre. */
function partirNombre(texto: string, nombrePrimero: boolean): { apellido: string; nombre?: string } | null {
  const v = soloMayusculas(texto);
  if (v.includes(',')) {
    const [ap, ...no] = v.split(',');
    if (limpiarNombre(ap).length < 2) return null;
    const nombre = limpiarNombre(no.join(' '));
    return { apellido: capitalizar(limpiarNombre(ap)), ...(nombre ? { nombre: capitalizar(nombre) } : {}) };
  }
  const pal = limpiarNombre(v).split(' ').filter(Boolean);
  if (!pal.length || pal.join('').length < 2) return null;
  if (pal.length === 1) return { apellido: capitalizar(pal[0]) };
  // Sin coma: se toma la última palabra como apellido si viene "Nombre Apellido", si no la primera
  return nombrePrimero
    ? { nombre: capitalizar(pal.slice(0, -1).join(' ')), apellido: capitalizar(pal[pal.length - 1]) }
    : { apellido: capitalizar(pal[0]), nombre: capitalizar(pal.slice(1).join(' ')) };
}

const fechaValida = (d: number, m: number, y: number) =>
  d >= 1 && d <= 31 && m >= 1 && m <= 12 && y >= 1990 && y <= new Date().getFullYear();

function fechasEn(linea: string): { iso: string; y: number }[] {
  const out: { iso: string; y: number }[] = [];
  const t = sinAcentos(linea.toUpperCase());
  for (const m of t.matchAll(/\b(\d{1,2})\s*[/.\-]\s*(\d{1,2})\s*[/.\-]\s*(\d{4})\b/g)) {
    const [d, mm, y] = [Number(m[1]), Number(m[2]), Number(m[3])];
    if (fechaValida(d, mm, y)) out.push({ iso: `${y}-${String(mm).padStart(2, '0')}-${String(d).padStart(2, '0')}`, y });
  }
  for (const m of t.matchAll(/\b(\d{1,2})\s+([A-Z]{3})[A-Z]*(?:\s*\/\s*[A-Z]{3}[A-Z]*)?\s+(\d{4})\b/g)) {
    const mes = MESES[m[2]];
    const [d, y] = [Number(m[1]), Number(m[3])];
    if (mes && fechaValida(d, Number(mes), y)) out.push({ iso: `${y}-${mes}-${String(d).padStart(2, '0')}`, y });
  }
  return out;
}

function dnisEn(linea: string): string[] {
  const out: string[] = [];
  for (const m of linea.matchAll(/(?<![\d.])(\d{1,2}[.\s]?\d{3}[.\s]?\d{3})(?![\d.])/g)) {
    const n = m[1].replace(/\D/g, '');
    if (n.length >= 7 && n.length <= 8 && Number(n) >= 1000000) out.push(n);
  }
  return out;
}

/** Interpreta la zona de lectura mecánica (líneas con <<) del DNI. */
function leerMrz(lineas: string[]): Partial<DatosDni> {
  const res: Partial<DatosDni> = {};
  const mrz = lineas.map((l) => l.replace(/\s/g, '').toUpperCase()).filter((l) => l.includes('<<') || /^[0-9]{6}[0-9<][MFX<][0-9]{6}/.test(l));
  for (const l of mrz) {
    const nac = l.match(/^(\d{2})(\d{2})(\d{2})[0-9<][MFX<]\d{6}/);
    if (nac) {
      const yy = Number(nac[1]);
      const y = yy > new Date().getFullYear() % 100 ? 1900 + yy : 2000 + yy;
      if (fechaValida(Number(nac[3]), Number(nac[2]), y)) res.fechaNacimiento = `${y}-${nac[2]}-${nac[3]}`;
    }
    const doc = l.match(/^I[A-Z<]ARG(\d{8,9})/);
    if (doc) res.dni = String(Number(doc[1].slice(0, 8)));
    const nom = l.match(/^([A-Z]+(?:<[A-Z]+)*)<<([A-Z]+(?:<[A-Z]+)*)<*$/);
    if (nom) {
      res.apellido = capitalizar(nom[1].replace(/</g, ' '));
      res.nombre = capitalizar(nom[2].replace(/</g, ' '));
    }
  }
  return res;
}

/** Busca el valor de un campo: lo que sigue a la etiqueta en la misma línea, o la línea siguiente. */
function valorDe(lineas: string[], etiqueta: RegExp, excluir?: RegExp): string {
  for (let i = 0; i < lineas.length; i++) {
    const norm = sinAcentos(lineas[i].toUpperCase());
    if (!etiqueta.test(norm) || (excluir && excluir.test(norm))) continue;
    const resto = limpiarNombre(lineas[i].replace(/^[^:]*:/, '').replace(new RegExp(etiqueta.source, 'i'), ''))
      .replace(/\b(SURNAME|NAME|NOMBRES?|APELLIDOS?|NAMES)\b/gi, '')
      .trim();
    if (resto.length >= 2 && lineas[i].includes(':')) return resto;
    for (let j = i + 1; j < Math.min(i + 3, lineas.length); j++) {
      const v = limpiarNombre(lineas[j]);
      if (v.length >= 2 && !/\b(NOMBRES?|NAME|APELLIDOS?|SEXO|SEX|NACIONALIDAD|DOCUMENTO|FECHA|EJEMPLAR|ESCUELA|DNI)\b/i.test(sinAcentos(v))) return v;
    }
  }
  return '';
}

export function parsearTextoLibre(texto: string): Partial<DatosDni> & { escuela?: string } {
  const lineas = texto.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const res: Partial<DatosDni> & { escuela?: string } = { ...leerMrz(lineas) };
  const up = lineas.map((l) => sinAcentos(l.toUpperCase()));

  // Carnet de la liga: "APELLIDO Y NOMBRES: GOMEZ, LUCAS"
  const iCarnet = up.findIndex((l) => /APELLIDOS?\s*Y\s*NOMBRES?|NOMBRES?\s*Y\s*APELLIDOS?|\bAFILIAD[OA]\s*:|\bBENEFICIARI[OA]\s*:|\bTITULAR\s*:|\bJUGADOR\s*:|\bPARTICIPANTE\s*:/.test(l));
  const nombrePrimero = iCarnet >= 0 && /NOMBRES?\s*Y\s*APELLIDO/.test(up[iCarnet]);
  if (iCarnet >= 0) {
    const enLinea = lineas[iCarnet].includes(':') ? lineas[iCarnet].split(':').slice(1).join(':') : '';
    const v = soloMayusculas(limpiarNombre(enLinea).length >= 2 ? enLinea : lineas[iCarnet + 1] || '');
    const separado = partirNombre(v, nombrePrimero);
    if (separado) Object.assign(res, separado);
  }
  if (!res.apellido) {
    const ap = valorDe(lineas, /\bAPELLIDOS?\b|\bSURNAME\b/, /\bY\s*NOMBRE/);
    if (ap) res.apellido = capitalizar(ap);
  }
  if (!res.nombre) {
    const no = valorDe(lineas, /\bNOMBRES?\b|\bNAME\b/, /APELLIDO|SURNAME/);
    if (no) res.nombre = capitalizar(no);
  }

  if (!res.apellido) {
    const linea = lineas.find((l) => {
      const t = sinAcentos(l).replace(/[,.]/g, ' ').trim();
      const pal = t.split(/\s+/);
      return (
        pal.length >= 2 && pal.length <= 5 &&
        pal.every((w) => /^[A-Z][A-Z'-]+$/.test(w)) &&
        !pal.some((w) => PALABRAS_NO_NOMBRE.has(w))
      );
    });
    const separado = linea ? partirNombre(linea, false) : null;
    if (separado) Object.assign(res, separado);
  }

  const esc = soloMayusculas(valorDe(lineas, /\bESCUELA\b|\bCLUB\b|\bINSTITUCION\b/, /ESCUELAS DE FUTBOL/));
  if (esc) res.escuela = esc;

  if (!res.dni) {
    const cerca = up.flatMap((l, i) => (/DOCUMENTO|D\.?\s?N\.?\s?I|DOCUMENT|\bDOC\b|NRO\.?\s*DOC/.test(l) ? [l, up[i + 1] || ''] : []));
    res.dni = dnisEn(cerca.join(' '))[0] || dnisEn(up.join('\n'))[0];
  }
  if (!res.fechaNacimiento) {
    const cerca = up.flatMap((l, i) => (/NACIMIENTO|BIRTH|F(?:ECHA)?\.?\s*(?:DE\s*)?NAC|\bNAC\b/.test(l) ? [l, up[i + 1] || ''] : []));
    // Si no hay etiqueta, la fecha más vieja (las otras suelen ser emisión o vencimiento)
    const f = fechasEn(cerca.join('\n'))[0] || fechasEn(up.join('\n')).sort((a, b) => a.y - b.y)[0];
    if (f) res.fechaNacimiento = f.iso;
  }
  Object.keys(res).forEach((k) => {
    const key = k as keyof typeof res;
    if (!res[key]) delete res[key];
  });
  return res;
}

/** Prepara la imagen para leer texto: escala de grises, más contraste, recorte (en %) y giro opcionales. */
async function prepararParaTexto(
  foto: Blob,
  recorte?: { x: number; y: number; w: number; h: number } | null,
  giro: 0 | 90 | -90 = 0
): Promise<Blob> {
  const bmp = await createImageBitmap(foto);
  const sx = recorte ? bmp.width * recorte.x : 0;
  const sy = recorte ? bmp.height * recorte.y : 0;
  const sw = recorte ? bmp.width * recorte.w : bmp.width;
  const sh = recorte ? bmp.height * recorte.h : bmp.height;
  const escala = Math.min(3, 2200 / Math.max(sw, sh));
  const w = Math.round(sw * escala);
  const h = Math.round(sh * escala);
  const canvas = document.createElement('canvas');
  canvas.width = giro ? h : w;
  canvas.height = giro ? w : h;
  const ctx = canvas.getContext('2d')!;
  ctx.filter = 'grayscale(1) contrast(1.5)';
  if (giro === 90) {
    ctx.translate(canvas.width, 0);
    ctx.rotate(Math.PI / 2);
  } else if (giro === -90) {
    ctx.translate(0, canvas.height);
    ctx.rotate(-Math.PI / 2);
  }
  ctx.drawImage(bmp, sx, sy, sw, sh, 0, 0, w, h);
  bmp.close();
  return new Promise((ok, mal) => canvas.toBlob((b) => (b ? ok(b) : mal(new Error('imagen'))), 'image/png'));
}

type Worker = Awaited<ReturnType<typeof import('tesseract.js')['createWorker']>>;

async function reconocer(worker: Worker, img: Blob): Promise<string> {
  return (await worker.recognize(img)).data.text || '';
}

const tieneDatos = (t: string) => {
  const p = parsearTextoLibre(t);
  return [p.dni, p.apellido, p.fechaNacimiento].filter(Boolean).length;
};

export async function leerTexto(foto: Blob): Promise<string> {
  const { createWorker } = await import('tesseract.js');
  const worker = await createWorker('spa');
  try {
    let texto = await reconocer(worker, await prepararParaTexto(foto));
    // Foto de costado: se prueba girándola
    if (tieneDatos(texto) < 2) {
      for (const giro of [-90, 90] as const) {
        const otro = await reconocer(worker, await prepararParaTexto(foto, null, giro));
        if (tieneDatos(otro) > tieneDatos(texto)) texto = otro;
        if (tieneDatos(texto) >= 2) break;
      }
    }
    // Carnet de la liga: se vuelve a leer solo la zona de datos, ampliada
    if (/APELLIDO\s*Y\s*NOMBRE|CARNET DE PARTICIPANTE/i.test(texto) && /CREDENCIAL OFICIAL|PARTICIPANTE/i.test(texto)) {
      const zona = await prepararParaTexto(foto, { x: 0.29, y: 0.47, w: 0.69, h: 0.47 });
      texto = (await reconocer(worker, zona)) + '\n' + texto;
    }
    return texto;
  } finally {
    await worker.terminate();
  }
}

/**
 * Lee la foto o captura y devuelve los datos que encuentre.
 * 1) Código de barras del DNI  2) Código QR (DNI nuevo / digital)  3) Texto impreso (DNI digital, carnet).
 */
export async function leerDni(foto: File, onEtapa?: (etapa: 'codigo' | 'texto') => void): Promise<DatosLeidos | null> {
  onEtapa?.('codigo');
  const intentos: Blob[] = [foto];
  try {
    intentos.push(await reducir(foto, 1800));
    intentos.push(await reducir(foto, 1200));
  } catch {
    /* si no se puede reducir, probamos solo con el original */
  }
  for (const img of intentos) {
    const res = await readBarcodes(img, { formats: ['PDF417', 'QRCode'], tryHarder: true, tryRotate: true, maxNumberOfSymbols: 2 });
    for (const r of res) {
      if (!r.isValid) continue;
      const datos = parsearDni(r.text);
      if (datos) return { ...datos, origen: 'codigo', codigo: r.text };
      const libre = parsearTextoLibre(r.text.replace(/[@|;]/g, '\n'));
      if (libre.dni && libre.fechaNacimiento && libre.apellido) return { ...libre, origen: 'codigo' };
    }
  }

  onEtapa?.('texto');
  try {
    const texto = await leerTexto(foto);
    // Carnets viejos de la liga: los datos están escritos a mano y no se pueden leer bien
    const up = sinAcentos(texto.toUpperCase());
    if (/LIGA\s*PARTICIPANDO|ESCUELAS\s*DE\s*FUTBOL/.test(up) && !/CREDENCIAL OFICIAL|CARNET DE PARTICIPANTE/.test(up)) {
      return { origen: 'manuscrito' };
    }
    const datos = parsearTextoLibre(texto);
    // Nombres de una o dos letras son errores de lectura
    if (datos.apellido && datos.apellido.replace(/[^\p{L}]/gu, '').length < 3) delete datos.apellido;
    if (datos.nombre && !/\p{L}{3}/u.test(datos.nombre)) delete datos.nombre;
    if (datos.dni || datos.apellido || datos.fechaNacimiento) return { ...datos, origen: 'texto' };
  } catch {
    /* sin conexión o sin memoria: se completa a mano */
  }
  return null;
}

/** Achica la foto del chico para que pese poco (≈60 KB). */
export function comprimirFoto(foto: File): Promise<Blob> {
  return reducir(foto, 640, 0.8);
}

/** Foto del documento (DNI o carnet) para adjuntar: más grande para que se lean los datos, menos de 1 MB. */
export async function comprimirDocumento(foto: File): Promise<Blob> {
  for (const [lado, calidad] of [[1600, 0.82], [1300, 0.75], [1000, 0.7]] as const) {
    const b = await reducir(foto, lado, calidad);
    if (b.size < 950_000) return b;
  }
  return reducir(foto, 800, 0.65);
}
