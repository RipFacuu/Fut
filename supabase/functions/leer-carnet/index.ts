import { createClient } from 'npm:@supabase/supabase-js@2';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

// Primera lectura con Sonnet; si algo no queda claro, segunda lectura con Opus (mejor con letra a mano)
const MODELO = Deno.env.get('MODELO_CARNET') || 'claude-sonnet-5-5';
const MODELO_2 = Deno.env.get('MODELO_CARNET_2') || 'claude-opus-5-5';

const herramienta = {
  name: 'registrar_carnet',
  description: 'Registra los datos leidos del carnet.',
  input_schema: {
    type: 'object',
    properties: {
      es_carnet: { type: 'boolean', description: 'true si la imagen es un carnet de la liga (o un documento con datos de un chico)' },
      apellido: { type: ['string', 'null'] },
      nombre: { type: ['string', 'null'] },
      escuela: { type: ['string', 'null'], description: 'Escuela o club, copiado EXACTO de la lista dada si coincide' },
      fecha_nacimiento: { type: ['string', 'null'], description: 'Fecha de nacimiento, formato YYYY-MM-DD' },
      fecha_clara: { type: 'boolean', description: 'true si estas seguro de cada digito de la fecha' },
      dni: { type: ['string', 'null'], description: 'Numero de DNI, solo digitos' },
      dni_claro: { type: 'boolean', description: 'true si estas seguro de cada digito del DNI' },
      digitos_dudosos: { type: 'string', description: 'Que digitos dudas y entre que opciones (vacio si ninguno)' },
    },
    required: ['es_carnet', 'apellido', 'nombre', 'escuela', 'fecha_nacimiento', 'fecha_clara', 'dni', 'dni_claro', 'digitos_dudosos'],
  },
};

const sistema = (escuelas: string[]) =>
  [
    'Lees carnets de una liga de futbol infantil de Argentina (Liga Participando). La mayoria estan completados A MANO con birome.',
    'El carnet tiene: foto del chico, "Escuela", "Apellido y Nombres", "Fecha de Nac.:" (DD/MM/AA, a veces DD/MM/AAAA) y "D.N.I. Nº:" (8 digitos, a veces con puntos, ej 52.466.843).',
    'Tambien puede ser el carnet impreso nuevo (CARNET DE PARTICIPANTE / CREDENCIAL OFICIAL) o un DNI.',
    'La foto puede estar girada, inclinada, con reflejo o sacada de costado: leela igual. Mira cada digito con cuidado.',
    'Ayudas: los chicos nacieron entre 2005 y 2022. El DNI de un chico argentino tiene 8 digitos y los primeros dos suelen ser el anio de nacimiento menos 1960 (ej: nacido en 2012 -> DNI 52.xxx.xxx; en 2016 -> 56.xxx.xxx), mas o menos 1.',
    'Un anio de 2 digitos (ej /12) es 2012. Ojo con 1 y 7, 4 y 9, 3 y 8, 5 y 6, 0 y 6 escritos a mano.',
    'Devolve apellido, nombre, escuela, fecha y DNI tal como estan escritos (nombres con mayuscula inicial).',
    `Escuelas posibles (usa el nombre exacto de la que coincida, o null si ninguna): ${escuelas.join(' | ')}.`,
    'fecha_clara / dni_claro: true solo si estas seguro de cada digito. Si dudas de alguno, igual devolve tu mejor lectura, marca false y explica en digitos_dudosos.',
    'Si un dato no aparece, null. No inventes datos. Responde SIEMPRE llamando a la herramienta, sin texto aparte.',
  ].join('\n');

type Lectura = Record<string, unknown>;

async function leer(key: string, modelo: string, imagen: string, escuelas: string[]): Promise<Lectura | null> {
  const resp = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: { 'x-api-key': key, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
    body: JSON.stringify({
      model: modelo,
      max_tokens: 3000,
      system: sistema(escuelas),
      tools: [herramienta],
      tool_choice: { type: 'auto' },
      messages: [{
        role: 'user',
        content: [
          { type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: imagen } },
          { type: 'text', text: 'Lee los datos de este carnet.' },
        ],
      }],
    }),
  });
  if (!resp.ok) {
    console.error('anthropic', modelo, resp.status, (await resp.text()).slice(0, 300));
    return null;
  }
  const data = await resp.json();
  const uso = data.content?.find((c: { type: string }) => c.type === 'tool_use');
  return uso ? (uso.input as Lectura) : null;
}

const fechaValida = (f: unknown): string | null => {
  if (typeof f !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(f) || isNaN(Date.parse(f))) return null;
  const anio = Number(f.slice(0, 4));
  return anio >= 1990 && new Date(f) <= new Date() ? f : null;
};
const dniValido = (d: unknown): string => {
  const x = typeof d === 'string' ? d.replace(/\D/g, '') : '';
  return /^\d{7,8}$/.test(x) ? x : '';
};
// El DNI de los chicos sigue al anio de nacimiento (2012 -> 52 millones): sirve para detectar un digito mal leido
const coherente = (dni: string, fecha: string | null) => {
  if (!dni || !fecha || dni.length !== 8) return true;
  const anio = Number(fecha.slice(0, 4));
  if (anio < 2003) return true;
  return Math.abs(Number(dni) / 1e6 - (anio - 1960)) <= 2.5;
};

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  try {
    const { imagen } = await req.json();
    if (typeof imagen !== 'string' || imagen.length < 1000 || imagen.length > 6_000_000) return json({ error: 'IMAGEN_INVALIDA' }, 400);
    const key = Deno.env.get('ANTHROPIC_API_KEY');
    if (!key) return json({ error: 'SIN_CLAVE_IA' }, 503);

    const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
    const { data: esc } = await sb.from('escuelas').select('nombre').eq('activo', true);
    const escuelas = (esc ?? []).map((e) => String(e.nombre).trim()).sort();

    const evaluar = (l: Lectura | null) => {
      const fecha = fechaValida(l?.fecha_nacimiento);
      const dni = dniValido(l?.dni);
      const claro = !!l?.fecha_clara && !!l?.dni_claro;
      return { l, fecha, dni, claro, ok: !!fecha && !!dni && coherente(dni, fecha) };
    };

    let r = evaluar(await leer(key, MODELO, imagen, escuelas));
    let pasada = 1;
    if (r.l?.es_carnet !== false && !(r.ok && r.claro)) {
      const r2 = evaluar(await leer(key, MODELO_2, imagen, escuelas));
      pasada = 2;
      // Si las dos lecturas coinciden, es confiable aunque alguna dudara
      const coinciden = r.ok && r2.ok && r.fecha === r2.fecha && r.dni === r2.dni;
      if (r2.l && (r2.ok || !r.ok)) r = r2;
      if (coinciden) r = { ...r, claro: true };
    }
    if (!r.l) return json({ error: 'ERROR_IA' }, 502);
    const l = r.l;
    console.log('carnet', JSON.stringify({ pasada, es_carnet: l.es_carnet, ok: r.ok, claro: r.claro, f: !!r.fecha, d: !!r.dni, coherente: coherente(r.dni, r.fecha) }));

    const escuela = typeof l.escuela === 'string' && escuelas.includes(l.escuela) ? l.escuela : null;
    const nombre = typeof l.nombre === 'string' && l.nombre.trim() ? l.nombre.trim().slice(0, 80) : null;
    const apellido = typeof l.apellido === 'string' && l.apellido.trim() ? l.apellido.trim().slice(0, 80) : null;
    // Se guarda la lectura en el servidor: la inscripción toma DNI y fecha de acá (no del formulario).
    // Si la IA no quedó segura, igual se acepta pero queda "a revisar" para la escuela y el admin.
    let lectura_id: string | null = null;
    if (l.es_carnet && r.ok && apellido) {
      const { data: ins, error } = await sb
        .from('lecturas_carnet')
        .insert({ dni: r.dni, fecha: r.fecha, nombre, apellido, escuela, revisar: !r.claro })
        .select('id')
        .single();
      if (error) console.error('lectura', error.message);
      lectura_id = ins?.id ?? null;
    }
    return json({
      ok: true,
      carnet: { es_carnet: !!l.es_carnet, apellido, nombre, escuela, fecha_nacimiento: r.fecha, dni: r.dni || null, dudoso: !r.claro, lectura_id },
    });
  } catch (e) {
    console.error(e);
    return json({ error: 'ERROR' }, 400);
  }
});
