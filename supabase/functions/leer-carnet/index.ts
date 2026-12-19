import { createClient } from 'npm:@supabase/supabase-js@2';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

const MODELO = Deno.env.get('MODELO_CARNET') || 'claude-sonnet-5-5';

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
      fecha_nacimiento: { type: ['string', 'null'], description: 'Fecha de nacimiento escrita en el carnet, formato YYYY-MM-DD' },
      dudoso: { type: 'boolean', description: 'true si algun dato no se lee con claridad' },
    },
    required: ['es_carnet', 'apellido', 'nombre', 'escuela', 'fecha_nacimiento', 'dudoso'],
  },
};

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  try {
    const { imagen } = await req.json();
    if (typeof imagen !== 'string' || imagen.length < 1000 || imagen.length > 4_000_000) return json({ error: 'IMAGEN_INVALIDA' }, 400);
    const key = Deno.env.get('ANTHROPIC_API_KEY');
    if (!key) return json({ error: 'SIN_CLAVE_IA' }, 503);

    const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
    const { data: esc } = await sb.from('escuelas').select('nombre').eq('activo', true);
    const escuelas = (esc ?? []).map((e) => String(e.nombre).trim()).sort();

    const resp = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: { 'x-api-key': key, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
      body: JSON.stringify({
        model: MODELO,
        max_tokens: 2000,
        system: [
          'Lees carnets de una liga de futbol infantil de Argentina (Liga Participando). Muchos estan completados a mano.',
          'Devolve apellido, nombre, escuela/club y fecha de nacimiento tal como estan escritos. Nombres con mayuscula inicial.',
          `Escuelas posibles (usa el nombre exacto de la que coincida, o null si ninguna): ${escuelas.join(' | ')}.`,
          'La fecha puede estar como DD/MM/AA o DD/MM/AAAA: devolvela como YYYY-MM-DD (anios de 2 digitos son 20XX).',
          'Si algo no se lee con claridad marca dudoso=true; si un dato no aparece, null. No inventes datos.',
          'Responde SIEMPRE llamando a la herramienta, sin texto aparte.',
        ].join('\n'),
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
      console.error('anthropic', resp.status, (await resp.text()).slice(0, 300));
      return json({ error: 'ERROR_IA' }, 502);
    }
    const data = await resp.json();
    const uso = data.content?.find((c: { type: string }) => c.type === 'tool_use');
    if (!uso) { console.error('sin tool_use', JSON.stringify(data).slice(0, 300)); return json({ error: 'ERROR_IA' }, 502); }
    const l = uso.input as Record<string, unknown>;
    const fecha = typeof l.fecha_nacimiento === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(l.fecha_nacimiento) ? l.fecha_nacimiento : null;
    const escuela = typeof l.escuela === 'string' && escuelas.includes(l.escuela) ? l.escuela : null;
    return json({ ok: true, carnet: { es_carnet: !!l.es_carnet, apellido: l.apellido || null, nombre: l.nombre || null, escuela, fecha_nacimiento: fecha, dudoso: !!l.dudoso } });
  } catch (e) {
    console.error(e);
    return json({ error: 'ERROR' }, 400);
  }
});
