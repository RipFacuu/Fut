import { createClient } from 'npm:@supabase/supabase-js@2';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

type Zona = { id: number; nombre: string };
function gruposDeZonas(zonas: Zona[]): { nombre: string; zonas: Zona[] }[] {
  const grupos = new Map<string, Zona[]>();
  for (const z of zonas) {
    const n = z.nombre.toUpperCase();
    const zn = n.match(/Z-?\s*(\d+)/);
    const base = n.replace(/ZONA\s*\d+/, '').replace(/PRINCIPAL|REVANCHA/, '').replace(/Z-?\s*\d+/, '').trim();
    const key = zn ? `${base} Z${zn[1]}` : base;
    grupos.set(key, [...(grupos.get(key) || []), z]);
  }
  return [...grupos.values()].map((zs) => {
    const nums = zs.map((z) => z.nombre.match(/(?:ZONA\s*|Z-?\s*)(\d+)/i)?.[1]).filter(Boolean);
    const base = zs[0].nombre.replace(/ZONA\s*\d+|principal|revancha|Z-?\s*\d+/gi, '').trim();
    return { nombre: `${base} · Zona ${[...new Set(nums)].join(' y ')}`, zonas: zs.sort((a, b) => a.id - b.id) };
  });
}

const MODELO = Deno.env.get('MODELO_PLANILLA') || 'claude-sonnet-5-5';

const herramienta = {
  name: 'registrar_planilla',
  description: 'Registra todos los partidos y resultados leidos de la planilla.',
  input_schema: {
    type: 'object',
    properties: {
      fecha: { type: ['string', 'null'], description: 'Numero o nombre de la fecha si aparece (ej: "Fecha 9")' },
      partidos: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            local: { type: 'string', description: 'Nombre del equipo local, copiado EXACTO de la lista de equipos dada' },
            visitante: { type: 'string', description: 'Nombre del equipo visitante, copiado EXACTO de la lista de equipos dada' },
            resaltado: { type: 'boolean', description: 'true si la fila del partido esta resaltada/subrayada en amarillo (ya cargada)' },
            notas: { type: 'string', description: 'Aclaraciones o dudas sobre el partido (vacio si no hay)' },
            resultados: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  categoria: { type: 'string', description: 'Categoria copiada EXACTA de la lista de categorias dada' },
                  tipo: { type: 'string', enum: ['principal', 'revancha'] },
                  goles_local: { type: ['integer', 'null'] },
                  goles_visitante: { type: ['integer', 'null'] },
                  penales_local: { type: ['integer', 'null'], description: 'Numero entre parentesis del local, null si no hay' },
                  penales_visitante: { type: ['integer', 'null'] },
                  wo: { type: ['string', 'null'], enum: ['local', 'visitante', null], description: 'Si fue W.O., el equipo que GANA por W.O.' },
                  dudoso: { type: 'boolean', description: 'true si no se lee con claridad' },
                },
                required: ['categoria', 'tipo', 'goles_local', 'goles_visitante', 'penales_local', 'penales_visitante', 'wo', 'dudoso'],
              },
            },
          },
          required: ['local', 'visitante', 'resaltado', 'resultados'],
        },
      },
    },
    required: ['fecha', 'partidos'],
  },
};

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  try {
    const { token, imagen, zonas, liga_id } = await req.json();
    if (typeof token !== 'string' || !/^[0-9a-f-]{36}$/.test(token)) return json({ error: 'SESION_INVALIDA' }, 401);
    if (typeof imagen !== 'string' || imagen.length > 7_000_000) return json({ error: 'IMAGEN_INVALIDA' }, 400);
    const auto = !Array.isArray(zonas) || !zonas.length;
    if (auto && !Number(liga_id)) return json({ error: 'SIN_ZONAS' }, 400);

    const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
    const { data: ses } = await sb.from('sesiones').select('expires_at').eq('token', token).eq('tipo', 'admin').maybeSingle();
    if (!ses || new Date(ses.expires_at) < new Date()) return json({ error: 'SESION_INVALIDA' }, 401);

    const key = Deno.env.get('ANTHROPIC_API_KEY');
    if (!key) return json({ error: 'SIN_CLAVE_IA' }, 503);

    // Zonas: las indicadas, o todas las de la liga para que la IA detecte de qué planilla es
    const { data: todas } = auto
      ? await sb.from('zonas').select('id, nombre').eq('liga_id', Number(liga_id))
      : await sb.from('zonas').select('id, nombre').in('id', zonas.map(Number).filter(Boolean));
    const ids = (todas ?? []).map((z) => z.id);
    const { data: filas } = await sb.from('posiciones_editable').select('equipo_nombre, zona_id').in('zona_id', ids);
    const { data: cats } = await sb.from('categorias').select('nombre, zona_id').in('zona_id', ids);
    const grupos = auto ? gruposDeZonas((todas ?? []) as Zona[]) : [{ nombre: 'esta planilla', zonas: (todas ?? []) as Zona[] }];
    const detalleGrupos = grupos.map((g) => {
      const zid = new Set(g.zonas.map((z) => z.id));
      const eq = [...new Set((filas ?? []).filter((f) => zid.has(f.zona_id)).map((f) => String(f.equipo_nombre).trim()))].sort();
      const ca = [...new Set((cats ?? []).filter((c) => zid.has(c.zona_id)).map((c) => String(c.nombre).trim()))].sort();
      const rev = g.zonas.some((z) => /revancha/i.test(z.nombre));
      return { ...g, eq, ca, rev };
    });
    const equipos = [...new Set(detalleGrupos.flatMap((g) => g.eq))].sort();
    const categorias = [...new Set(detalleGrupos.flatMap((g) => g.ca))].sort();
    const zs = todas;
    const hayRevancha = detalleGrupos.some((g) => g.rev);
    const tool = structuredClone(herramienta);
    if (auto) {
      tool.input_schema.properties = {
        grupo: { type: 'string', enum: detalleGrupos.map((g) => g.nombre), description: 'De qué planilla/zona se trata, según los equipos que aparecen' },
        ...tool.input_schema.properties,
      } as typeof tool.input_schema.properties;
      (tool.input_schema.required as string[]) = ['grupo', 'fecha', 'partidos'];
    }

    const instrucciones = [
      'Sos un asistente que lee planillas de resultados de una liga de futbol infantil de Argentina.',
      auto
        ? 'Primero identifica de que planilla se trata segun los equipos que aparecen (campo grupo). Planillas posibles, con sus equipos y categorias:\n' +
          detalleGrupos.map((g) => `- "${g.nombre}"${g.rev ? ' (tiene principal y revancha)' : ''}: equipos ${g.eq.join(' | ')}; categorias ${g.ca.join(' | ')}`).join('\n') +
          '\nUsa SOLO los equipos y categorias de la planilla elegida, con los nombres exactos.'
        : `Zonas de esta planilla: ${(zs ?? []).map((z) => z.nombre).join(', ')}.\nEquipos posibles (usa SIEMPRE uno de estos nombres exactos, el mas parecido): ${equipos.join(' | ')}.\nCategorias posibles (usa SIEMPRE una de estas exactas): ${categorias.join(' | ')}.`,
      'La fecha suele estar escrita arriba de la planilla (ej: "Fecha 9" o "9na fecha"): devolvela como "Fecha N".',
      'FORMATO HABITUAL (planilla de un partido): arriba dice la zona (ej "zona 3-4", usala para elegir la planilla) y la FECHA; abajo dos recuadros LOCAL y VISITANTE con el nombre de cada equipo escrito a mano.',
      'Despues una tabla RESULTADOS: cada fila es una categoria (ej 2011/12, 2015, "2016 PRINCIPAL", "2016 REVANCHA") y hay columnas GOLES y (PENALES) para el LOCAL y para el VISITANTE. El numero entre parentesis son los penales.',
      'Las filas que dicen PRINCIPAL o REVANCHA indican el tipo del resultado; "2016 PRINCIPAL" es categoria 2016 tipo principal. Las filas sin esa palabra son tipo principal. Si una fila de categoria esta vacia, no generes resultado.',
      'Si la planilla trae varias fotos o varios partidos, cada uno va como un partido aparte.',
      'FORMATO VIEJO (si aparece): cada fila es un partido y cada columna una categoria, resultados como goles(penales), ej "2(3)"; el primero es el local.',
      hayRevancha
        ? 'En el formato viejo, una celda con "X/Y" es PRINCIPAL / REVANCHA de esa categoria.'
        : 'Si la zona no tiene revancha, todos los resultados son de tipo "principal".',
      'W.O. significa walkover: indica en "wo" que equipo GANA por W.O. y deja goles en null.',
      'Si una fila o partido esta resaltado o subrayado en amarillo, marca resaltado=true (ya fue cargado antes).',
      'La categoria devolvela con el nombre exacto de la lista dada que corresponda (sin la palabra PRINCIPAL/REVANCHA, que va en tipo).',
      'Si una celda esta vacia o tachada, no generes resultado para esa categoria. Si algo no se lee con claridad, marca dudoso=true. No inventes datos.',
      'Responde SIEMPRE llamando a la herramienta registrar_planilla, sin texto aparte.',
    ].join('\n');

    const resp = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: { 'x-api-key': key, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
      body: JSON.stringify({
        model: MODELO,
        max_tokens: 16000,
        system: instrucciones,
        tools: [tool],
        tool_choice: { type: 'auto' },
        messages: [
          {
            role: 'user',
            content: [
              { type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: imagen } },
              { type: 'text', text: 'Lee todos los partidos y resultados de esta planilla.' },
            ],
          },
        ],
      }),
    });
    if (!resp.ok) {
      const t = await resp.text();
      console.error('anthropic', resp.status, t.slice(0, 500));
      return json({ error: resp.status === 401 ? 'CLAVE_IA_INVALIDA' : 'ERROR_IA' }, 502);
    }
    const data = await resp.json();
    const uso = data.content?.find((c: { type: string }) => c.type === 'tool_use');
    if (!uso) return json({ error: 'ERROR_IA' }, 502);
    const lectura = uso.input as { grupo?: string };
    const g = auto ? detalleGrupos.find((x) => x.nombre === lectura.grupo) : null;
    return json({ ok: true, lectura, grupo: g ? { nombre: g.nombre, zonas: g.zonas.map((z) => z.id) } : null });
  } catch (e) {
    console.error(e);
    return json({ error: 'ERROR' }, 400);
  }
});

