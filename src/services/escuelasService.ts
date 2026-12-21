import { FichaMedica } from '../utils/fichaMedica';
import { supabase } from '../lib/supabase';

export const ADMIN_TOKEN_KEY = 'admin_rpc_token';
export const ESCUELA_SESSION_KEY = 'escuela_session';

export interface EscuelaAdmin {
  id: number;
  nombre: string;
  usuario: string | null;
  activo: boolean;
  created_at: string;
  total: number;
  pendientes: number;
  aprobados: number;
}

export interface EscuelaPublica {
  id: number;
  nombre: string;
}

export type EstadoJugador = 'pendiente' | 'aprobado' | 'rechazado';

export interface Jugador {
  id: number;
  nombre: string;
  apellido: string;
  dni: string;
  fecha_nacimiento: string;
  tutor_nombre: string;
  tutor_telefono: string;
  tutor_email: string | null;
  estado: EstadoJugador;
  carnet: boolean;
  cuota_al_dia: boolean;
  seguro_pago: boolean;
  observaciones: string | null;
  created_at: string;
  ficha_medica: FichaMedica | null;
  tiene_documento: boolean;
  mundialito: boolean;
  verificado: boolean;
  fecha_carnet: string | null;
  origen_datos: 'dni' | 'carnet';
}

export interface EscuelaSession {
  /** true cuando el admin entró al panel de esta escuela */
  admin?: boolean;
  token: string;
  nombre: string;
}

const MENSAJES: Record<string, string> = {
  SESION_INVALIDA: 'Tu sesión venció. Volvé a iniciar sesión.',
  ESCUELA_INACTIVA: 'Esta escuela está desactivada. Consultá con la liga.',
  CREDENCIALES_INVALIDAS: 'Usuario o contraseña incorrectos.',
  USUARIO_EXISTE: 'Ya existe una escuela con ese usuario.',
  PASSWORD_CORTA: 'La contraseña tiene que tener al menos 6 caracteres.',
  DATOS_INCOMPLETOS: 'Completá todos los campos obligatorios.',
  ESCUELA_INVALIDA: 'La escuela elegida no está disponible.',
  DNI_INVALIDO: 'Revisá el DNI: tiene que tener entre 7 y 9 números.',
  FECHA_INVALIDA: 'Revisá la fecha de nacimiento.',
  YA_INSCRIPTO: 'Este DNI ya está inscripto en esa escuela.',
  FOTO_INVALIDA: 'No se pudo guardar la foto. Probá de nuevo.',
  FICHA_INCOMPLETA: 'Faltan datos en la ficha médica. Revisala y volvé a enviar.',
  NO_ENCONTRADO: 'No se encontró el jugador.',
  DNI_REQUERIDO: 'Falta la foto del carnet del año pasado o del DNI del jugador: la fecha de nacimiento se toma de ahí.',
  JUGADOR_NO_ENCONTRADO: 'No se encontró el jugador.',
};

export class EscuelasError extends Error {
  code: string;
  constructor(code: string) {
    super(MENSAJES[code] ?? 'Ocurrió un error. Probá de nuevo en unos minutos.');
    this.code = code;
  }
}

async function rpc<T>(fn: string, params: Record<string, unknown> = {}): Promise<T> {
  const { data, error } = await supabase.rpc(fn as never, params as never);
  if (error) {
    const code = Object.keys(MENSAJES).find((k) => error.message?.includes(k)) ?? 'DESCONOCIDO';
    throw new EscuelasError(code);
  }
  return data as T;
}

// ---------- Admin ----------
export const getAdminToken = () => localStorage.getItem(ADMIN_TOKEN_KEY);

export async function adminLoginRpc(email: string, password: string): Promise<void> {
  const token = await rpc<string>('admin_login', { p_email: email, p_password: password });
  localStorage.setItem(ADMIN_TOKEN_KEY, token);
}

export async function listarEscuelas(): Promise<EscuelaAdmin[]> {
  return rpc<EscuelaAdmin[]>('admin_listar_escuelas', { p_token: getAdminToken() });
}

export async function crearEscuela(nombre: string, usuario: string, password: string): Promise<void> {
  await rpc('admin_crear_escuela', { p_token: getAdminToken(), p_nombre: nombre, p_usuario: usuario, p_password: password });
}

export async function actualizarEscuela(id: number, cambios: { nombre?: string; activo?: boolean; password?: string }): Promise<void> {
  await rpc('admin_actualizar_escuela', {
    p_token: getAdminToken(),
    p_id: id,
    p_nombre: cambios.nombre ?? null,
    p_activo: cambios.activo ?? null,
    p_password: cambios.password ?? null,
  });
}

export async function asignarUsuario(id: number, usuario: string, password: string): Promise<void> {
  await rpc('admin_asignar_usuario', { p_token: getAdminToken(), p_id: id, p_usuario: usuario, p_password: password });
}

// ---------- Público (padres) ----------
export async function escuelasPublicas(): Promise<EscuelaPublica[]> {
  return rpc<EscuelaPublica[]>('escuelas_publicas');
}

export async function inscribirJugador(datos: {
  escuelaId: number;
  nombre: string;
  apellido: string;
  dni: string;
  fechaNacimiento: string;
  tutorNombre: string;
  tutorTelefono: string;
  tutorEmail?: string;
  fotoPath?: string | null;
  ficha?: FichaMedica;
  docPath?: string | null;
  codigoDni?: string | null;
  lecturaCarnet?: string | null;
}): Promise<void> {
  await rpc('inscribir_jugador', {
    p_escuela_id: datos.escuelaId,
    p_nombre: datos.nombre,
    p_apellido: datos.apellido,
    p_dni: datos.dni,
    p_fecha_nacimiento: datos.fechaNacimiento,
    p_tutor_nombre: datos.tutorNombre,
    p_tutor_telefono: datos.tutorTelefono,
    p_tutor_email: datos.tutorEmail || null,
    p_foto_path: datos.fotoPath ?? null,
    p_ficha: datos.ficha ?? null,
    p_doc_path: datos.docPath ?? null,
    p_codigo_dni: datos.codigoDni ?? null,
    p_lectura_carnet: datos.lecturaCarnet ?? null,
  });
}

export async function subirFotoJugador(foto: Blob): Promise<string> {
  const path = `inscripciones/${crypto.randomUUID()}.jpg`;
  const { error } = await supabase.storage.from('fotos-jugadores').upload(path, foto, { contentType: 'image/jpeg' });
  if (error) throw new EscuelasError('FOTO_INVALIDA');
  return path;
}

// ---------- Escuela ----------
export function getEscuelaSession(): EscuelaSession | null {
  try {
    const raw = localStorage.getItem(ESCUELA_SESSION_KEY);
    return raw ? (JSON.parse(raw) as EscuelaSession) : null;
  } catch {
    return null;
  }
}

export async function escuelaLogin(usuario: string, password: string): Promise<EscuelaSession> {
  const rows = await rpc<EscuelaSession[]>('escuela_login', { p_usuario: usuario, p_password: password });
  const session = rows[0];
  localStorage.setItem(ESCUELA_SESSION_KEY, JSON.stringify(session));
  return session;
}

export async function escuelaLogout(): Promise<void> {
  const s = getEscuelaSession();
  localStorage.removeItem(ESCUELA_SESSION_KEY);
  if (s) {
    try {
      await rpc('cerrar_sesion', { p_token: s.token });
    } catch {
      /* sin importancia */
    }
  }
}

export async function listarJugadores(): Promise<Jugador[]> {
  return rpc<Jugador[]>('escuela_jugadores', { p_token: getEscuelaSession()?.token });
}

export async function actualizarJugador(
  id: number,
  cambios: { estado?: EstadoJugador; carnet?: boolean; cuota?: boolean; seguro?: boolean; observaciones?: string; mundialito?: boolean }
): Promise<void> {
  await rpc('escuela_actualizar_jugador', {
    p_token: getEscuelaSession()?.token,
    p_id: id,
    p_estado: cambios.estado ?? null,
    p_carnet: cambios.carnet ?? null,
    p_cuota: cambios.cuota ?? null,
    p_seguro: cambios.seguro ?? null,
    p_observaciones: cambios.observaciones ?? null,
    p_mundialito: cambios.mundialito ?? null,
  });
}

/** Cuotas pagadas del año: jugador_id → meses pagados (1 a 12). */
export async function cuotasEscuela(anio: number): Promise<Record<number, number[]>> {
  const filas = await rpc<{ jugador_id: number; mes: number; pagada: boolean }[]>('escuela_cuotas', {
    p_token: getEscuelaSession()?.token,
    p_anio: anio,
  });
  const out: Record<number, number[]> = {};
  (filas || []).forEach((f) => {
    if (f.pagada) (out[f.jugador_id] ||= []).push(f.mes);
  });
  return out;
}

export async function marcarCuota(jugadorId: number, anio: number, mes: number, pagada: boolean): Promise<void> {
  await rpc('escuela_marcar_cuota', {
    p_token: getEscuelaSession()?.token,
    p_jugador_id: jugadorId,
    p_anio: anio,
    p_mes: mes,
    p_pagada: pagada,
  });
}

export async function fotosEscuela(): Promise<Record<string, string>> {
  const { data, error } = await supabase.functions.invoke('fotos-escuela', {
    body: { token: getEscuelaSession()?.token },
  });
  if (error || !data?.fotos) return {};
  return data.fotos as Record<string, string>;
}

export async function urlDocumento(id: number): Promise<string> {
  const { data, error } = await supabase.functions.invoke('fotos-escuela', {
    body: { token: getEscuelaSession()?.token, accion: 'documento', jugador_id: id },
  });
  if (error || !data?.url) throw new Error('No se pudo abrir el documento.');
  return data.url as string;
}

export async function eliminarJugador(id: number): Promise<void> {
  const { data, error } = await supabase.functions.invoke('fotos-escuela', {
    body: { token: getEscuelaSession()?.token, accion: 'eliminar', jugador_id: id },
  });
  if (error || !data?.ok) throw new Error('No se pudo eliminar. Solo se pueden borrar jugadores rechazados.');
}

export type CarnetLeido = {
  es_carnet: boolean;
  apellido: string | null;
  nombre: string | null;
  escuela: string | null;
  fecha_nacimiento: string | null;
  dni: string | null;
  dudoso: boolean;
  lectura_id: string | null;
};

/** Lee con IA un carnet viejo escrito a mano. Devuelve null si la IA no está disponible o falla. */
export async function leerCarnetIA(archivo: Blob): Promise<CarnetLeido | null> {
  try {
    const bmp = await createImageBitmap(archivo);
    const escala = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
    const c = document.createElement('canvas');
    c.width = Math.round(bmp.width * escala);
    c.height = Math.round(bmp.height * escala);
    c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height);
    bmp.close();
    const imagen = c.toDataURL('image/jpeg', 0.85).split(',')[1];
    const { data, error } = await supabase.functions.invoke('leer-carnet', { body: { imagen } });
    if (error || !data?.carnet) return null;
    return data.carnet as CarnetLeido;
  } catch {
    return null;
  }
}

export type JugadorAdmin = {
  id: number;
  escuela: string;
  nombre: string;
  apellido: string;
  dni: string;
  fecha_nacimiento: string;
  origen_datos: 'dni' | 'carnet';
  fecha_carnet: string | null;
  tiene_documento: boolean;
  estado: string;
};

export async function adminBuscarJugadores(q: string, escuelaId?: number | null): Promise<JugadorAdmin[]> {
  return rpc<JugadorAdmin[]>('admin_buscar_jugadores', { p_q: q, p_escuela_id: escuelaId || null });
}

/** Links temporales (10 min) a la foto del documento y a la foto del jugador. Solo admin. */
export async function adminImagenesJugador(id: number): Promise<{ documento: string | null; foto: string | null }> {
  const { data, error } = await supabase.functions.invoke('admin-documento', { body: { token: getAdminToken(), jugador_id: id } });
  if (error || !data?.ok) throw new Error('No se pudieron abrir las imágenes.');
  return { documento: data.documento, foto: data.foto };
}

export async function adminCorregirJugador(id: number, datos: { nombre: string; apellido: string; dni: string; fecha: string }): Promise<void> {
  await rpc('admin_corregir_jugador', { p_id: id, p_nombre: datos.nombre, p_apellido: datos.apellido, p_dni: datos.dni, p_fecha: datos.fecha });
}

/** El admin entra al panel de una escuela (con todas sus funciones) sin usar el usuario de la escuela. */
export async function adminEntrarEscuela(escuelaId: number): Promise<EscuelaSession> {
  const rows = await rpc<EscuelaSession[]>('admin_sesion_escuela', { p_escuela_id: escuelaId });
  const session = { ...rows[0], admin: true };
  localStorage.setItem(ESCUELA_SESSION_KEY, JSON.stringify(session));
  return session;
}
