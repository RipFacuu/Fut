// Carga de resultados desde fotos de planillas (lectura con IA + reglas de la liga)
import { supabase } from '../lib/supabase';
import { getAdminToken } from './escuelasService';

export interface ResultadoLeido {
  categoria: string;
  tipo: 'principal' | 'revancha';
  goles_local: number | null;
  goles_visitante: number | null;
  penales_local: number | null;
  penales_visitante: number | null;
  wo: 'local' | 'visitante' | null;
  dudoso: boolean;
}

export interface PartidoLeido {
  local: string;
  visitante: string;
  resaltado: boolean;
  notas?: string;
  resultados: ResultadoLeido[];
}

export interface LecturaPlanilla {
  fecha: string | null;
  partidos: PartidoLeido[];
}

export interface Zona {
  id: number;
  nombre: string;
}
export interface Categoria {
  id: number;
  nombre: string;
  zona_id: number;
}
export interface FilaPosicion {
  id: number;
  equipo_nombre: string;
  zona_id: number;
  categoria_id: number;
  pj: number;
  puntos: number;
}

const MENSAJES: Record<string, string> = {
  SESION_INVALIDA: 'Tu sesión venció. Volvé a iniciar sesión en el panel.',
  SIN_CLAVE_IA: 'Falta configurar la clave de la IA. Pedile a Facundo que la cargue.',
  CLAVE_IA_INVALIDA: 'La clave de la IA no es válida o no tiene saldo.',
  ERROR_IA: 'La IA no pudo leer la planilla. Probá con una foto más nítida.',
  IMAGEN_INVALIDA: 'La foto es demasiado grande o no es válida.',
};

export const norm = (s: string) =>
  (s || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .replace(/[^A-Z0-9/]/g, '');

/** Agrupa las zonas de una liga como vienen en las planillas (Zona 1 y 2 juntas, principal + revancha juntas). */
export function gruposDeZonas(zonas: Zona[]): { nombre: string; zonas: Zona[] }[] {
  const grupos = new Map<string, Zona[]>();
  for (const z of zonas) {
    const n = z.nombre.toUpperCase();
    const zn = n.match(/Z-?\s*(\d+)/);
    const base = n
      .replace(/ZONA\s*\d+/, '')
      .replace(/PRINCIPAL|REVANCHA/, '')
      .replace(/Z-?\s*\d+/, '')
      .trim();
    const key = zn ? `${base} Z${zn[1]}` : base;
    grupos.set(key, [...(grupos.get(key) || []), z]);
  }
  return [...grupos.values()].map((zs) => {
    const nums = zs.map((z) => z.nombre.match(/(?:ZONA\s*|Z-?\s*)(\d+)/i)?.[1]).filter(Boolean);
    const base = zs[0].nombre.replace(/ZONA\s*\d+|principal|revancha|Z-?\s*\d+/gi, '').trim();
    const unicos = [...new Set(nums)];
    return { nombre: `${base} · Zona ${unicos.join(' y ')}`, zonas: zs.sort((a, b) => a.id - b.id) };
  });
}

/** Puntos de un resultado según las reglas de la liga. */
export function puntosResultado(r: ResultadoLeido): { local: number; visitante: number } | null {
  if (r.wo === 'local') return { local: 3, visitante: 1 };
  if (r.wo === 'visitante') return { local: 1, visitante: 3 };
  if (r.goles_local == null || r.goles_visitante == null) return null;
  let local = r.goles_local > r.goles_visitante ? 3 : r.goles_local < r.goles_visitante ? 1 : 2;
  let visitante = r.goles_visitante > r.goles_local ? 3 : r.goles_visitante < r.goles_local ? 1 : 2;
  if (r.penales_local != null && r.penales_visitante != null) {
    if (r.penales_local > r.penales_visitante) local += 1;
    else if (r.penales_local < r.penales_visitante) visitante += 1;
    else {
      local += 1;
      visitante += 1;
    }
  }
  return { local, visitante };
}

export const textoResultado = (r: ResultadoLeido) => {
  if (r.wo) return `W.O. (gana ${r.wo})`;
  const g = (goles: number | null, pen: number | null) => `${goles ?? '?'}${pen != null ? `(${pen})` : ''}`;
  return `${g(r.goles_local, r.penales_local)} - ${g(r.goles_visitante, r.penales_visitante)}`;
};

export interface LineaPreview {
  partidoIdx: number;
  resIdx: number;
  categoria: string;
  tipo: 'principal' | 'revancha';
  filaLocal?: FilaPosicion;
  filaVisitante?: FilaPosicion;
  puntos: { local: number; visitante: number } | null;
  clave?: string;
  problema?: string;
}

/** Busca la fila de la tabla de posiciones de un equipo en una categoría. */
function buscarFila(
  equipo: string,
  categoria: string,
  tipo: 'principal' | 'revancha',
  zonas: Zona[],
  categorias: Categoria[],
  filas: FilaPosicion[]
): FilaPosicion | undefined {
  const zonasTipo = zonas.filter((z) => (tipo === 'revancha') === /revancha/i.test(z.nombre));
  const candidatas = filas.filter(
    (f) => norm(f.equipo_nombre) === norm(equipo) && zonasTipo.some((z) => z.id === f.zona_id)
  );
  for (const f of candidatas) {
    const cat = categorias.find((c) => c.id === f.categoria_id);
    if (cat && norm(cat.nombre) === norm(categoria)) return f;
  }
  return undefined;
}

export function armarPreview(
  lectura: LecturaPlanilla,
  fecha: string,
  zonas: Zona[],
  categorias: Categoria[],
  filas: FilaPosicion[],
  yaCargadas: Set<string>
): LineaPreview[] {
  const lineas: LineaPreview[] = [];
  const equipos = new Set(filas.map((f) => norm(f.equipo_nombre)));
  lectura.partidos.forEach((p, pi) => {
    p.resultados.forEach((r, ri) => {
      const l: LineaPreview = { partidoIdx: pi, resIdx: ri, categoria: r.categoria, tipo: r.tipo, puntos: puntosResultado(r) };
      if (!equipos.has(norm(p.local))) l.problema = `No encontramos el equipo "${p.local}"`;
      else if (!equipos.has(norm(p.visitante))) l.problema = `No encontramos el equipo "${p.visitante}"`;
      else {
        l.filaLocal = buscarFila(p.local, r.categoria, r.tipo, zonas, categorias, filas);
        l.filaVisitante = buscarFila(p.visitante, r.categoria, r.tipo, zonas, categorias, filas);
        if (!l.filaLocal || !l.filaVisitante)
          l.problema = `Categoría ${r.categoria}${r.tipo === 'revancha' ? ' (revancha)' : ''} no encontrada para ${!l.filaLocal ? p.local : p.visitante}`;
      }
      if (!l.problema && !l.puntos) l.problema = 'Resultado incompleto';
      if (l.filaLocal && l.filaVisitante) {
        const [a, b] = [l.filaLocal.id, l.filaVisitante.id].sort((x, y) => x - y);
        l.clave = `${norm(fecha)}|${a}-${b}`;
        if (yaCargadas.has(l.clave)) l.problema = 'Ya estaba cargado';
      }
      lineas.push(l);
    });
  });
  return lineas;
}

// ---------- Llamadas ----------

export async function aBase64(file: Blob): Promise<string> {
  const bmp = await createImageBitmap(file);
  const escala = Math.min(1, 2200 / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas');
  c.width = Math.round(bmp.width * escala);
  c.height = Math.round(bmp.height * escala);
  c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height);
  bmp.close();
  return c.toDataURL('image/jpeg', 0.88).split(',')[1];
}

export async function leerPlanilla(foto: File | string, zonas: number[]): Promise<LecturaPlanilla> {
  return (await leerPlanillaAuto(foto, zonas, 0)).lectura;
}

/** Lee la planilla. Si no se pasan zonas, la IA detecta de qué planilla de la liga se trata. */
export async function leerPlanillaAuto(
  foto: File | string,
  zonas: number[] | null,
  ligaId: number
): Promise<{ lectura: LecturaPlanilla; grupo: { nombre: string; zonas: number[] } | null }> {
  const imagen = typeof foto === 'string' ? foto : await aBase64(foto);
  const { data, error } = await supabase.functions.invoke('leer-planilla', {
    body: { token: getAdminToken(), imagen, zonas: zonas && zonas.length ? zonas : null, liga_id: ligaId },
  });
  if (error) {
    let codigo = 'ERROR_IA';
    try {
      const ctx = (error as { context?: Response }).context;
      if (ctx) codigo = (await ctx.json()).error || codigo;
    } catch {
      /* sin detalle */
    }
    throw new Error(MENSAJES[codigo] || 'No se pudo leer la planilla.');
  }
  if (!data?.lectura) throw new Error(MENSAJES.ERROR_IA);
  return { lectura: data.lectura as LecturaPlanilla, grupo: data.grupo || null };
}

async function codigoError(error: unknown, porDefecto: string): Promise<string> {
  try {
    const ctx = (error as { context?: Response }).context;
    if (ctx) return (await ctx.json()).error || porDefecto;
  } catch {
    /* sin detalle */
  }
  return porDefecto;
}

/** Conversación con la IA sobre la planilla. Devuelve la respuesta y, si corresponde, la lectura corregida. */
export async function chatPlanilla(params: {
  zonas: number[];
  mensajes: { rol: 'user' | 'assistant'; texto: string }[];
  lectura: LecturaPlanilla | null;
  imagenes: string[];
  problemas: string[];
}): Promise<{ texto: string; lectura: LecturaPlanilla | null }> {
  const { data, error } = await supabase.functions.invoke('chat-planilla', { body: { token: getAdminToken(), ...params } });
  if (error) throw new Error(MENSAJES[await codigoError(error, 'ERROR_IA')] || 'La IA no respondió. Probá de nuevo.');
  return { texto: data?.texto || '', lectura: (data?.lectura as LecturaPlanilla) || null };
}

export async function datosZonas(ligaId: number) {
  const { data: zonas } = await supabase.from('zonas').select('id, nombre').eq('liga_id', ligaId).order('id');
  const ids = (zonas || []).map((z) => z.id);
  const [{ data: categorias }, { data: filas }, { data: cargadas }] = await Promise.all([
    supabase.from('categorias').select('id, nombre, zona_id').in('zona_id', ids),
    supabase.from('posiciones_editable').select('id, equipo_nombre, zona_id, categoria_id, pj, puntos').in('zona_id', ids),
    supabase.from('resultados_cargados').select('clave'),
  ]);
  return {
    zonas: (zonas || []) as Zona[],
    categorias: (categorias || []) as Categoria[],
    filas: (filas || []) as FilaPosicion[],
    yaCargadas: new Set((cargadas || []).map((c: { clave: string }) => c.clave)),
  };
}

export async function aplicarResultados(
  filas: { id: number; pj0: number; pts0: number; dpj: number; dpts: number }[],
  partidos: { clave: string; fecha: string; detalle: unknown }[]
): Promise<number> {
  const { data, error } = await supabase.rpc('admin_aplicar_resultados', { p_filas: filas, p_partidos: partidos });
  if (error) {
    if (error.message.includes('YA_CARGADO')) throw new Error('Alguno de esos partidos ya estaba cargado. Volvé a leer la planilla.');
    if (error.message.includes('CAMBIO_CONCURRENTE'))
      throw new Error('La tabla cambió mientras revisabas (alguien cargó otra cosa). Volvé a leer la planilla.');
    if (error.message.includes('SESION_INVALIDA')) throw new Error(MENSAJES.SESION_INVALIDA);
    throw new Error('No se pudo cargar. No se cambió nada.');
  }
  return data as number;
}
