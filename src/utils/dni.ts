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

/** Lee la foto del DNI y devuelve los datos, o null si no encuentra el código. */
export async function leerDni(foto: File): Promise<DatosDni | null> {
  const intentos: Blob[] = [foto];
  try {
    intentos.push(await reducir(foto, 1800));
    intentos.push(await reducir(foto, 1200));
  } catch {
    /* si no se puede reducir, probamos solo con el original */
  }
  for (const img of intentos) {
    const res = await readBarcodes(img, { formats: ['PDF417'], tryHarder: true, tryRotate: true, maxNumberOfSymbols: 1 });
    for (const r of res) {
      const datos = r.isValid ? parsearDni(r.text) : null;
      if (datos) return datos;
    }
  }
  return null;
}

/** Achica la foto del chico para que pese poco (≈60 KB). */
export function comprimirFoto(foto: File): Promise<Blob> {
  return reducir(foto, 640, 0.8);
}
