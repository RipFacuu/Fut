import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Bot, CheckCircle2, ImagePlus, Loader2, RotateCcw, Send, AlertTriangle, ChevronDown } from 'lucide-react';
import { useLeague } from '../../contexts/LeagueContext';
import { getAdminToken } from '../../services/escuelasService';
import {
  Categoria,
  FilaPosicion,
  LecturaPlanilla,
  Zona,
  aBase64,
  aplicarResultados,
  armarPreview,
  chatPlanilla,
  datosZonas,
  gruposDeZonas,
  leerPlanillaAuto,
  textoResultado,
} from '../../services/resultadosService';
import { cn } from '../../utils/cn';

interface Mensaje {
  id: number;
  rol: 'user' | 'assistant';
  texto: string;
  fotos?: string[];
  error?: boolean;
}

let sec = 0;
const nuevoId = () => ++sec;

const AsistenteResultadosPage: React.FC = () => {
  const { leagues } = useLeague();
  const [ligaId, setLigaId] = useState(1);
  const [datos, setDatos] = useState<{ zonas: Zona[]; categorias: Categoria[]; filas: FilaPosicion[]; yaCargadas: Set<string> } | null>(null);
  // -1 = detectar automáticamente con la primera foto
  const [grupoIdx, setGrupoIdx] = useState(-1);
  const [fecha, setFecha] = useState('');
  const [mensajes, setMensajes] = useState<Mensaje[]>([]);
  const [texto, setTexto] = useState('');
  const [adjuntos, setAdjuntos] = useState<File[]>([]);
  const [lectura, setLectura] = useState<LecturaPlanilla | null>(null);
  const [imagenes, setImagenes] = useState<string[]>([]);
  const [pensando, setPensando] = useState<string | null>(null);
  const [aplicando, setAplicando] = useState(false);
  const [verTabla, setVerTabla] = useState(true);
  const finRef = useRef<HTMLDivElement>(null);

  const recargar = () => datosZonas(ligaId).then(setDatos);
  useEffect(() => {
    setDatos(null);
    recargar();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ligaId]);

  const grupos = useMemo(() => (datos ? gruposDeZonas(datos.zonas) : []), [datos]);
  const grupo = grupoIdx >= 0 ? grupos[grupoIdx] : undefined;
  const zonasIds = grupo ? grupo.zonas.map((z) => z.id) : [];

  const lineas = useMemo(
    () => (lectura && datos && grupo ? armarPreview(lectura, fecha, grupo.zonas, datos.categorias, datos.filas, datos.yaCargadas) : []),
    [lectura, datos, grupo, fecha]
  );

  // Qué se carga: sin problemas, sin dudas y que no estaba resaltado en amarillo
  const estado = useMemo(() => {
    const ok: typeof lineas = [];
    const problemas: string[] = [];
    const dudas: string[] = [];
    let resaltados = 0;
    for (const l of lineas) {
      const p = lectura!.partidos[l.partidoIdx];
      const r = p.resultados[l.resIdx];
      const nombre = `${p.local} vs ${p.visitante} · ${l.categoria}${l.tipo === 'revancha' ? ' revancha' : ''}`;
      if (p.resaltado) resaltados++;
      else if (l.problema) problemas.push(`${nombre}: ${l.problema}`);
      else if (r.dudoso) dudas.push(`${nombre}: ${textoResultado(r)} (no se leía claro)`);
      else ok.push(l);
    }
    return { ok, problemas, dudas, resaltados };
  }, [lineas, lectura]);

  const resumen = useMemo(() => {
    const m = new Map<number, { fila: FilaPosicion; dpj: number; dpts: number }>();
    for (const l of estado.ok) {
      for (const [fila, pts] of [
        [l.filaLocal!, l.puntos!.local],
        [l.filaVisitante!, l.puntos!.visitante],
      ] as const) {
        const a = m.get(fila.id) || { fila, dpj: 0, dpts: 0 };
        a.dpj += 1;
        a.dpts += pts;
        m.set(fila.id, a);
      }
    }
    return [...m.values()].sort(
      (a, b) => a.fila.zona_id - b.fila.zona_id || a.fila.equipo_nombre.localeCompare(b.fila.equipo_nombre) || a.fila.categoria_id - b.fila.categoria_id
    );
  }, [estado]);

  useEffect(() => {
    finRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [mensajes, pensando, lectura]);

  const agregar = (m: Omit<Mensaje, 'id'>) => setMensajes((prev) => [...prev, { ...m, id: nuevoId() }]);

  const conversar = async (historial: Mensaje[], lect: LecturaPlanilla | null, imgs: string[], probs: string[], zonasConv = zonasIds) => {
    setPensando('Pensando…');
    try {
      const r = await chatPlanilla({
        zonas: zonasConv,
        mensajes: historial.filter((m) => !m.error).map((m) => ({ rol: m.rol, texto: m.texto })),
        lectura: lect,
        imagenes: imgs,
        problemas: probs,
      });
      if (r.lectura) {
        setLectura(r.lectura);
        if (!fecha && r.lectura.fecha) setFecha(r.lectura.fecha);
      }
      agregar({ rol: 'assistant', texto: r.texto || 'Listo.' });
    } catch (e) {
      agregar({ rol: 'assistant', texto: e instanceof Error ? e.message : 'No pude responder.', error: true });
    } finally {
      setPensando(null);
    }
  };

  const enviar = async () => {
    const t = texto.trim();
    if ((!t && !adjuntos.length) || pensando || !datos) return;
    const fotos = adjuntos;
    setTexto('');
    setAdjuntos([]);
    const msgUser: Mensaje = { id: nuevoId(), rol: 'user', texto: t, fotos: fotos.map((f) => URL.createObjectURL(f)) };
    const historial = [...mensajes, msgUser];
    setMensajes(historial);

    // 1) Foto nueva: lectura barata primero
    if (fotos.length) {
      setPensando('Leyendo la planilla…');
      try {
        const nuevas = await Promise.all(fotos.map((f) => aBase64(f)));
        const partidos = [...(lectura?.partidos || [])];
        let fechaLeida = fecha;
        let g = grupo;
        for (const b64 of nuevas) {
          const { lectura: l, grupo: detectado } = await leerPlanillaAuto(b64, g ? g.zonas.map((z) => z.id) : null, ligaId);
          if (!g) {
            const idx = detectado ? grupos.findIndex((x) => x.nombre === detectado.nombre) : -1;
            if (idx < 0) throw new Error('No pude reconocer de qué zona es la planilla. Elegila arriba y mandá la foto de nuevo.');
            g = grupos[idx];
            setGrupoIdx(idx);
          }
          partidos.push(...l.partidos);
          if (!fechaLeida && l.fecha) fechaLeida = l.fecha;
        }
        if (!g) return;
        const nuevaLectura = { fecha: fechaLeida || null, partidos };
        const imgs = [...imagenes, ...nuevas].slice(-4);
        setLectura(nuevaLectura);
        setImagenes(imgs);
        if (fechaLeida) setFecha(fechaLeida);

        const prev = armarPreview(nuevaLectura, fechaLeida, g.zonas, datos!.categorias, datos!.filas, datos!.yaCargadas);
        const probs = prev
          .filter((l) => !nuevaLectura.partidos[l.partidoIdx].resaltado && (l.problema || nuevaLectura.partidos[l.partidoIdx].resultados[l.resIdx].dudoso))
          .map((l) => {
            const p = nuevaLectura.partidos[l.partidoIdx];
            return `${p.local} vs ${p.visitante} ${l.categoria} ${l.tipo}: ${l.problema || 'dudoso'}`;
          });

        // 2) Si está todo claro y no hay pregunta, no hace falta conversar (no gasta)
        if (!probs.length && !t) {
          const n = prev.filter((l) => !nuevaLectura.partidos[l.partidoIdx].resaltado).length;
          agregar({
            rol: 'assistant',
            texto: `${!grupo ? `Es la planilla de ${g.nombre}${fechaLeida ? `, ${fechaLeida}` : ''}. ` : ''}Leí ${nuevaLectura.partidos.length} partidos (${n} resultados para cargar${
              prev.length - n ? `, ${prev.length - n} ya estaban resaltados en amarillo` : ''
            }). No encontré dudas. Revisá el antes → después y confirmá.`,
          });
          setPensando(null);
          return;
        }
        // 3) Hay dudas o el admin escribió algo: conversa con la IA
        await conversar(historial, nuevaLectura, imgs, probs, g.zonas.map((z) => z.id));
      } catch (e) {
        agregar({ rol: 'assistant', texto: e instanceof Error ? e.message : 'No pude leer la planilla.', error: true });
        setPensando(null);
      }
      return;
    }

    // Solo texto
    if (!lectura) {
      agregar({ rol: 'assistant', texto: 'Mandame primero la foto de la planilla (botón de la imagen, abajo a la izquierda).' });
      return;
    }
    await conversar(historial, lectura, imagenes, [...estado.problemas, ...estado.dudas]);
  };

  const confirmar = async () => {
    if (!fecha.trim()) {
      agregar({ rol: 'assistant', texto: 'Antes de cargar, escribí arriba de qué fecha es la planilla (por ejemplo "Fecha 9").', error: true });
      return;
    }
    setAplicando(true);
    try {
      const claves = estado.ok.map((l) => {
        const p = lectura!.partidos[l.partidoIdx];
        return {
          clave: l.clave!,
          fecha: fecha.trim(),
          detalle: { local: p.local, visitante: p.visitante, categoria: l.categoria, tipo: l.tipo, resultado: textoResultado(p.resultados[l.resIdx]) },
        };
      });
      await aplicarResultados(
        resumen.map((r) => ({ id: r.fila.id, pj0: r.fila.pj, pts0: r.fila.puntos, dpj: r.dpj, dpts: r.dpts })),
        claves
      );
      agregar({
        rol: 'assistant',
        texto: `Listo, cargado: ${claves.length} resultados de ${fecha.trim()} (${resumen.length} filas de la tabla).${
          estado.dudas.length || estado.problemas.length ? ' Lo que tenía dudas o problemas quedó afuera.' : ''
        } Podés mandar otra planilla.`,
      });
      setLectura(null);
      setImagenes([]);
      setFecha('');
      await recargar();
    } catch (e) {
      agregar({ rol: 'assistant', texto: e instanceof Error ? e.message : 'No se pudo cargar.', error: true });
    } finally {
      setAplicando(false);
    }
  };

  const reiniciar = (mantenerZona = false) => {
    setMensajes([]);
    setLectura(null);
    setImagenes([]);
    setFecha('');
    if (!mantenerZona) setGrupoIdx(-1);
  };

  if (!getAdminToken()) return <p className="p-6 text-slate-600">Volvé a iniciar sesión en el panel para usar esta sección.</p>;

  const nombreCat = (id: number) => datos?.categorias.find((c) => c.id === id)?.nombre.trim() || '';

  return (
    <div className="max-w-3xl flex flex-col min-h-[75vh]">
      <div className="flex items-start justify-between gap-3 mb-3">
        <div>
          <h1 className="text-2xl font-bold text-navy-900 flex items-center gap-2">
            <Bot className="text-green-600" size={24} /> Asistente de resultados
          </h1>
          <p className="text-sm text-slate-500">Mandale la foto de la planilla. Te pregunta lo que no entienda y nada se carga hasta que confirmes.</p>
        </div>
        <button onClick={() => reiniciar()} className="text-sm text-slate-500 flex items-center gap-1 hover:text-slate-800 whitespace-nowrap">
          <RotateCcw size={14} /> Nueva charla
        </button>
      </div>

      <div className="grid gap-2 sm:grid-cols-3 mb-3">
        <select className="border border-slate-300 rounded-xl px-3 py-2 text-sm" value={ligaId} onChange={(e) => { setLigaId(Number(e.target.value)); reiniciar(); }}>
          {leagues.map((l) => (
            <option key={l.id} value={l.id}>{l.name}</option>
          ))}
        </select>
        <select className="border border-slate-300 rounded-xl px-3 py-2 text-sm" value={grupoIdx} onChange={(e) => { reiniciar(true); setGrupoIdx(Number(e.target.value)); }}>
          <option value={-1}>Detectar zona automáticamente</option>
          {grupos.map((g, i) => (
            <option key={g.nombre} value={i}>{g.nombre}</option>
          ))}
        </select>
        <input className="border border-slate-300 rounded-xl px-3 py-2 text-sm" placeholder="Fecha (ej: Fecha 9)" value={fecha} onChange={(e) => setFecha(e.target.value)} />
      </div>

      {/* Conversación */}
      <div className="flex-1 bg-slate-50 border border-slate-200 rounded-2xl p-3 sm:p-4 space-y-3 overflow-y-auto">
        {mensajes.length === 0 && (
          <div className="text-center text-sm text-slate-500 py-10">
            <Bot className="mx-auto mb-2 text-slate-300" size={36} />
            Mandame la foto de la planilla: reconozco sola la zona y la fecha. Si querés, agregá un mensaje, por ejemplo:
            <br />
            <i>"Lo subrayado en amarillo ya está cargado"</i>
          </div>
        )}
        {mensajes.map((m) => (
          <div key={m.id} className={cn('flex', m.rol === 'user' ? 'justify-end' : 'justify-start')}>
            <div
              className={cn(
                'max-w-[85%] rounded-2xl px-3.5 py-2.5 text-[15px] whitespace-pre-wrap anim-fade-up',
                m.rol === 'user' ? 'bg-navy-900 text-white rounded-br-md' : m.error ? 'bg-red-50 text-red-800 border border-red-200 rounded-bl-md' : 'bg-white text-slate-800 border border-slate-200 rounded-bl-md'
              )}
            >
              {m.fotos && m.fotos.length > 0 && (
                <div className="flex gap-1.5 mb-1.5 flex-wrap">
                  {m.fotos.map((f) => (
                    <img key={f} src={f} alt="Planilla" className="h-24 rounded-lg object-cover" />
                  ))}
                </div>
              )}
              {m.texto}
            </div>
          </div>
        ))}
        {pensando && (
          <div className="flex items-center gap-2 text-sm text-slate-500">
            <Loader2 size={16} className="animate-spin" /> {pensando}
          </div>
        )}

        {/* Tarjeta para confirmar */}
        {lectura && !pensando && (
          <div className="bg-white border-2 border-green-200 rounded-2xl p-3.5 anim-fade-up">
            <p className="font-bold text-slate-900">Para cargar: {estado.ok.length} resultados</p>
            {estado.resaltados > 0 && <p className="text-xs text-slate-500 mt-0.5">{estado.resaltados} resaltados en amarillo quedan afuera (ya estaban cargados).</p>}
            {(estado.dudas.length > 0 || estado.problemas.length > 0) && (
              <div className="mt-2 text-xs space-y-1">
                {[...estado.problemas, ...estado.dudas].slice(0, 8).map((p) => (
                  <p key={p} className="text-orange-700 flex gap-1"><AlertTriangle size={12} className="mt-0.5 flex-shrink-0" /> {p}</p>
                ))}
                <p className="text-slate-500">Esto no se carga hasta aclararlo: respondé en el chat.</p>
              </div>
            )}
            {resumen.length > 0 && (
              <>
                <button onClick={() => setVerTabla((v) => !v)} className="mt-2 text-xs font-semibold text-navy-800 flex items-center gap-1">
                  <ChevronDown size={14} className={cn('transition-transform', verTabla && 'rotate-180')} /> Antes → después ({resumen.length} filas)
                </button>
                {verTabla && (
                  <div className="overflow-x-auto mt-1.5 max-h-72 overflow-y-auto">
                    <table className="w-full text-xs">
                      <tbody>
                        {resumen.map(({ fila, dpj, dpts }) => (
                          <tr key={fila.id} className="border-t border-slate-100">
                            <td className="py-1 font-semibold">{fila.equipo_nombre}</td>
                            <td className="text-slate-500">{nombreCat(fila.categoria_id)}{/revancha/i.test(datos?.zonas.find((z) => z.id === fila.zona_id)?.nombre || '') ? ' rev.' : ''}</td>
                            <td className="whitespace-nowrap">PJ {fila.pj}→<b>{fila.pj + dpj}</b></td>
                            <td className="whitespace-nowrap">Pts {fila.puntos}→<b>{fila.puntos + dpts}</b> <span className="text-green-700">+{dpts}</span></td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
                <button
                  onClick={confirmar}
                  disabled={aplicando || !estado.ok.length}
                  className="mt-3 w-full inline-flex items-center justify-center gap-2 py-3 rounded-xl bg-green-500 hover:bg-green-400 text-green-950 font-bold disabled:opacity-50"
                >
                  {aplicando ? <Loader2 size={18} className="animate-spin" /> : <CheckCircle2 size={18} />} Confirmar y cargar
                </button>
              </>
            )}
          </div>
        )}
        <div ref={finRef} />
      </div>

      {/* Escribir */}
      <div className="mt-3">
        {adjuntos.length > 0 && (
          <div className="flex gap-2 mb-2 flex-wrap">
            {adjuntos.map((a, i) => (
              <span key={i} className="text-xs bg-navy-50 text-navy-800 rounded-lg px-2 py-1">
                📷 {a.name.slice(0, 24)}
                <button className="ml-1 text-slate-500" onClick={() => setAdjuntos((x) => x.filter((_, j) => j !== i))}>×</button>
              </span>
            ))}
          </div>
        )}
        <div className="flex items-end gap-2">
          <label className={cn('p-3 rounded-xl border border-slate-300 bg-white cursor-pointer', (!datos || pensando) && 'opacity-50 pointer-events-none')} title="Adjuntar foto de la planilla">
            <ImagePlus size={20} className="text-navy-800" />
            <input
              type="file"
              accept="image/*"
              multiple
              className="hidden"
              onChange={(e) => {
                const f = [...(e.target.files || [])];
                e.target.value = '';
                setAdjuntos((x) => [...x, ...f].slice(0, 4));
              }}
            />
          </label>
          <textarea
            rows={1}
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                enviar();
              }
            }}
            placeholder={lectura ? 'Respondé o corregí algo…' : 'Escribí un mensaje (opcional) y adjuntá la foto'}
            className="flex-1 border border-slate-300 rounded-xl px-3 py-3 text-[15px] resize-none max-h-32"
          />
          <button
            onClick={enviar}
            disabled={!!pensando || (!texto.trim() && !adjuntos.length)}
            className="p-3 rounded-xl bg-navy-900 text-white disabled:opacity-40"
            aria-label="Enviar"
          >
            <Send size={20} />
          </button>
        </div>
      </div>
    </div>
  );
};

export default AsistenteResultadosPage;
