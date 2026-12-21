import { createClient } from 'npm:@supabase/supabase-js@2';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

// Solo el admin: links temporales a la foto del documento (DNI o carnet) y a la foto del jugador
Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  try {
    const { token, jugador_id, accion, escuela_id } = await req.json();
    if (typeof token !== 'string' || !/^[0-9a-f-]{36}$/.test(token)) return json({ error: 'SESION_INVALIDA' }, 401);
    const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
    const { data: ses } = await sb.from('sesiones').select('expires_at').eq('token', token).eq('tipo', 'admin').maybeSingle();
    if (!ses || new Date(ses.expires_at) < new Date()) return json({ error: 'SESION_INVALIDA' }, 401);

    // Fotos de los jugadores aprobados de una escuela (para imprimir los carnets)
    if (accion === 'fotos_escuela') {
      const { data: js } = await sb.from('jugadores').select('id, foto_path').eq('escuela_id', Number(escuela_id)).eq('estado', 'aprobado').not('foto_path', 'is', null);
      const lista = js ?? [];
      const fotos: Record<string, string> = {};
      if (lista.length) {
        const { data: firmadas } = await sb.storage.from('fotos-jugadores').createSignedUrls(lista.map((x) => x.foto_path as string), 60 * 30);
        lista.forEach((x, i) => {
          const u = firmadas?.[i]?.signedUrl;
          if (u) fotos[String(x.id)] = u;
        });
      }
      return json({ ok: true, fotos });
    }

    const { data: j } = await sb.from('jugadores').select('doc_path, foto_path').eq('id', Number(jugador_id)).maybeSingle();
    if (!j) return json({ error: 'NO_ENCONTRADO' }, 404);
    const firmar = async (path: string | null) => {
      if (!path) return null;
      const { data } = await sb.storage.from('fotos-jugadores').createSignedUrl(path, 60 * 10);
      return data?.signedUrl ?? null;
    };
    return json({ ok: true, documento: await firmar(j.doc_path), foto: await firmar(j.foto_path) });
  } catch (_e) {
    return json({ error: 'ERROR' }, 400);
  }
});
