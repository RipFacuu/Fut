import { createClient } from 'npm:@supabase/supabase-js@2';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

const MODELO = Deno.env.get('MODELO_PLANILLA') || 'claude-sonnet-5-5';

const resultado = {
  type: 'object',
  properties: {
    categoria: { type: 'string' },
    tipo: { type: 'string', enum: ['principal', 'revancha'] },
    goles_local: { type: ['integer', 'null'] },
    goles_visitante: { type: ['integer', 'null'] },
    penales_local: { type: ['integer', 'null'] },
    penales_visitante: { type: ['integer', 'null'] },
    wo: { type: ['string', 'null'], enum: ['local', 'visitante', null] },
    dudoso: { type: 'boolean' },
  },
  required: ['categoria', 'tipo', 'goles_local', 'goles_visitante', 'penales_local', 'penales_visitante', 'wo', 'dudoso'],
};

const herramienta = {
  name: 'actualizar_lectura',
  description:
    'Reemplaza la lectura completa de la planilla con la version corregida. Usala SOLO cuando el admin pide o confirma un cambio, o cuando releyendo la foto corregis un error. Envia SIEMPRE la lista completa de partidos (no solo los cambiados).',
  input_schema: {
    type: 'object',
    properties: {
      fecha: { type: ['string', 'null'] },
      partidos: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            local: { type: 'string' },
            visitante: { type: 'string' },
            resaltado: { type: 'boolean' },
            notas: { type: 'string' },
            resultados: { type: 'array', items: resultado },
          },
          required: ['local', 'visitante', 'resaltado', 'resultados'],
        },
      },
    },
    required: ['fecha', 'partidos'],
  },
};

type Msg = { rol: 'user' | 'assistant'; texto: string };

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  try {
    const { token, zonas, mensajes, lectura, imagenes, problemas } = await req.json();
    if (typeof token !== 'string' || !/^[0-9a-f-]{36}$/.test(token)) return json({ error: 'SESION_INVALIDA' }, 401);
    if (!Array.isArray(zonas) || !zonas.length || !Array.isArray(mensajes) || !mensajes.length) return json({ error: 'DATOS' }, 400);
    const imgs: string[] = Array.isArray(imagenes) ? imagenes.filter((x: unknown) => typeof x === 'string').slice(0, 4) : [];
    if (imgs.reduce((a, b) => a + b.length, 0) > 14_000_000) return json({ error: 'IMAGEN_INVALIDA' }, 400);
    const historial: Msg[] = mensajes.slice(-16).filter((m: Msg) => (m.rol === 'user' || m.rol === 'assistant') && typeof m.texto === 'string');

    const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
    const { data: ses } = await sb.from('sesiones').select('expires_at').eq('token', token).eq('tipo', 'admin').maybeSingle();
    if (!ses || new Date(ses.expires_at) < new Date()) return json({ error: 'SESION_INVALIDA' }, 401);
    const key = Deno.env.get('ANTHROPIC_API_KEY');
    if (!key) return json({ error: 'SIN_CLAVE_IA' }, 503);

    const ids = zonas.map(Number).filter(Boolean);
    const { data: zs } = await sb.from('zonas').select('id, nombre').in('id', ids);
    const { data: filas } = await sb.from('posiciones_editable').select('equipo_nombre').in('zona_id', ids);
    const { data: cats } = await sb.from('categorias').select('nombre').in('zona_id', ids);
    const equipos = [...new Set((filas ?? []).map((f) => String(f.equipo_nombre).trim()))].sort();
    const categorias = [...new Set((cats ?? []).map((c) => String(c.nombre).trim()))].sort();

    const system = [
      'Sos el asistente de carga de resultados de la Liga Participando (futbol infantil, Argentina). Hablas en español rioplatense, breve y claro, como un compañero de trabajo.',
      'El admin te manda fotos de planillas. Ya hay una lectura automatica de la foto (JSON abajo). Tu trabajo: aclarar dudas, corregir errores y dejar la lectura lista para que el admin la confirme.',
      'NUNCA cargas nada en la tabla: la carga la hace el admin con el boton Confirmar despues de ver el antes y despues. No digas que cargaste algo.',
      `Zonas: ${(zs ?? []).map((z) => z.nombre).join(', ')}.`,
      `Equipos validos (usa estos nombres exactos): ${equipos.join(' | ')}.`,
      `Categorias validas (exactas, sin la palabra PRINCIPAL/REVANCHA, que va en tipo): ${categorias.join(' | ')}.`,
      'Formato habitual: planilla de un partido con recuadros LOCAL y VISITANTE, y una tabla con una fila por categoria y columnas GOLES y (PENALES) de cada equipo. Filas "2016 PRINCIPAL"/"2016 REVANCHA" indican el tipo; las filas sin esa palabra son principal.',
      'Formato viejo: resultados goles(penales), ej "4(0)", el primero es el local; "X/Y" en una celda es PRINCIPAL/REVANCHA.',
      'W.O.: indica en wo que equipo GANA (el que pierde suma 1 punto, lo calcula la web). Filas resaltadas/subrayadas en amarillo ya fueron cargadas: resaltado=true.',
      'Si algo no se lee claro, PREGUNTA al admin en vez de inventar (ej: "En 2016 principal de Velez vs EFUL, ¿es 1(0) o 4(0)?"). Hace como maximo 3 preguntas por mensaje.',
      'Cuando el admin corrige o confirma algo, llama a actualizar_lectura con la lectura COMPLETA corregida (marca dudoso=false en lo que el admin confirmo) y despues responde en una o dos frases que cambiaste.',
      'Los puntos los calcula la web: no hagas cuentas de puntos salvo que te lo pidan.',
      `Lectura actual (JSON): ${JSON.stringify(lectura ?? null)}`,
      Array.isArray(problemas) && problemas.length ? `Problemas detectados por la web: ${problemas.slice(0, 40).join(' ; ')}` : 'La web no detecto problemas.',
    ].join('\n');

    const messages = historial.map((m, i) => {
      if (i === 0 && m.rol === 'user' && imgs.length) {
        return {
          role: 'user',
          content: [
            ...imgs.map((data) => ({ type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data } })),
            { type: 'text', text: m.texto || 'Esta es la planilla.' },
          ],
        };
      }
      return { role: m.rol, content: m.texto || '...' };
    });
    if (messages[0]?.role !== 'user') messages.unshift({ role: 'user', content: 'Hola' });

    const resp = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: { 'x-api-key': key, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
      body: JSON.stringify({ model: MODELO, max_tokens: 6000, system, tools: [herramienta], messages }),
    });
    if (!resp.ok) {
      console.error('anthropic', resp.status, (await resp.text()).slice(0, 400));
      return json({ error: resp.status === 401 ? 'CLAVE_IA_INVALIDA' : 'ERROR_IA' }, 502);
    }
    const data = await resp.json();
    let texto = (data.content || []).filter((c: { type: string }) => c.type === 'text').map((c: { text: string }) => c.text).join('\n').trim();
    const uso = (data.content || []).find((c: { type: string }) => c.type === 'tool_use');
    if (!texto && uso) texto = 'Listo, actualicé la lectura. Revisá el antes y después.';
    return json({ ok: true, texto, lectura: uso ? uso.input : null });
  } catch (e) {
    console.error(e);
    return json({ error: 'ERROR' }, 400);
  }
});

