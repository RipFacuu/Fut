import React, { useEffect, useMemo, useState } from 'react';
import { Camera, Loader2, CheckCircle2, AlertTriangle, Sparkles, RotateCcw } from 'lucide-react';
import { useLeague } from '../../contexts/LeagueContext';
import { getAdminToken } from '../../services/escuelasService';
import {
  Categoria,
  FilaPosicion,
  LecturaPlanilla,
  ResultadoLeido,
  Zona,
  aplicarResultados,
  armarPreview,
  datosZonas,
  gruposDeZonas,
  leerPlanillaAuto,
  norm,
  textoResultado,
} from '../../services/resultadosService';

const num = (v: string) => (v.trim() === '' ? null : Math.max(0, Math.min(99, parseInt(v, 10) || 0)));

const CargarResultadosPage: React.FC = () => {
  const { leagues } = useLeague();
  const [ligaId, setLigaId] = useState(1);
  const [datos, setDatos] = useState<{ zonas: Zona[]; categorias: Categoria[]; filas: FilaPosicion[]; yaCargadas: Set<string> } | null>(null);
  const [grupoIdx, setGrupoIdx] = useState(-1);
  const [fecha, setFecha] = useState('');
  const [lectura, setLectura] = useState<LecturaPlanilla | null>(null);
  const [incluidos, setIncluidos] = useState<Set<string>>(new Set());
  const [leyendo, setLeyendo] = useState(false);
  const [aplicando, setAplicando] = useState(false);
  const [error, setError] = useState('');
  const [hecho, setHecho] = useState('');

  const recargar = () => datosZonas(ligaId).then(setDatos).catch(() => setError('No se pudieron cargar las zonas.'));
  useEffect(() => {
    setDatos(null);
    recargar();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ligaId]);

  const grupos = useMemo(() => (datos ? gruposDeZonas(datos.zonas) : []), [datos]);
  const grupo = grupoIdx >= 0 ? grupos[grupoIdx] : undefined;
  const filasGrupo = useMemo(
    () => (datos && grupo ? datos.filas.filter((f) => grupo.zonas.some((z) => z.id === f.zona_id)) : []),
    [datos, grupo]
  );
  const equiposGrupo = useMemo(() => [...new Set(filasGrupo.map((f) => f.equipo_nombre.trim()))].sort(), [filasGrupo]);
  const categoriasGrupo = useMemo(
    () =>
      datos && grupo
        ? [...new Set(datos.categorias.filter((c) => grupo.zonas.some((z) => z.id === c.zona_id)).map((c) => c.nombre.trim()))]
        : [],
    [datos, grupo]
  );

  const lineas = useMemo(
    () => (lectura && datos && grupo ? armarPreview(lectura, fecha, grupo.zonas, datos.categorias, datos.filas, datos.yaCargadas) : []),
    [lectura, datos, grupo, fecha]
  );
  const keyDe = (pi: number, ri: number) => `${pi}-${ri}`;

  const elegirFotos = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const archivos = [...(e.target.files || [])];
    e.target.value = '';
    if (!archivos.length || !datos) return;
    setError('');
    setHecho('');
    setLeyendo(true);
    try {
      const partidos = [...(lectura?.partidos || [])];
      let fechaLeida = fecha;
      let g = grupo;
      for (const a of archivos) {
        const { lectura: l, grupo: detectado } = await leerPlanillaAuto(a, g ? g.zonas.map((z) => z.id) : null, ligaId);
        if (!g) {
          const idx = detectado ? grupos.findIndex((x) => x.nombre === detectado.nombre) : -1;
          if (idx < 0) throw new Error('No pude reconocer de qué zona es la planilla. Elegila en "Planilla de" y subí la foto de nuevo.');
          g = grupos[idx];
          setGrupoIdx(idx);
        }
        partidos.push(...l.partidos);
        if (!fechaLeida && l.fecha) fechaLeida = l.fecha;
      }
      setFecha(fechaLeida);
      const nueva = { fecha: fechaLeida || null, partidos };
      setLectura(nueva);
      // Por defecto se incluyen los válidos que no estaban resaltados en amarillo
      if (!g) return;
      const prev = armarPreview(nueva, fechaLeida, g.zonas, datos!.categorias, datos!.filas, datos!.yaCargadas);
      setIncluidos(new Set(prev.filter((l) => !l.problema && !nueva.partidos[l.partidoIdx].resaltado).map((l) => keyDe(l.partidoIdx, l.resIdx))));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo leer la planilla.');
    } finally {
      setLeyendo(false);
    }
  };

  const editarResultado = (pi: number, ri: number, cambio: Partial<ResultadoLeido>) =>
    setLectura((l) => {
      if (!l) return l;
      const partidos = l.partidos.map((p, i) =>
        i !== pi ? p : { ...p, resultados: p.resultados.map((r, j) => (j !== ri ? r : { ...r, ...cambio, dudoso: false })) }
      );
      return { ...l, partidos };
    });
  const editarEquipo = (pi: number, lado: 'local' | 'visitante', valor: string) =>
    setLectura((l) => (l ? { ...l, partidos: l.partidos.map((p, i) => (i === pi ? { ...p, [lado]: valor } : p)) } : l));

  const toggle = (k: string) =>
    setIncluidos((s) => {
      const n = new Set(s);
      if (n.has(k)) n.delete(k);
      else n.add(k);
      return n;
    });

  // Resumen antes → después por equipo y categoría
  const resumen = useMemo(() => {
    const m = new Map<number, { fila: FilaPosicion; dpj: number; dpts: number }>();
    for (const l of lineas) {
      if (l.problema || !l.puntos || !l.filaLocal || !l.filaVisitante || !incluidos.has(keyDe(l.partidoIdx, l.resIdx))) continue;
      for (const [fila, pts] of [
        [l.filaLocal, l.puntos.local],
        [l.filaVisitante, l.puntos.visitante],
      ] as const) {
        const a = m.get(fila.id) || { fila, dpj: 0, dpts: 0 };
        a.dpj += 1;
        a.dpts += pts;
        m.set(fila.id, a);
      }
    }
    return [...m.values()];
  }, [lineas, incluidos]);

  const nombreCat = (id: number) => datos?.categorias.find((c) => c.id === id)?.nombre.trim() || '';
  const nombreZona = (id: number) => datos?.zonas.find((z) => z.id === id)?.nombre || '';

  const confirmar = async () => {
    if (!fecha.trim()) {
      setError('Escribí de qué fecha es la planilla (por ejemplo "Fecha 9").');
      return;
    }
    const validas = lineas.filter((l) => !l.problema && l.clave && incluidos.has(keyDe(l.partidoIdx, l.resIdx)));
    if (!validas.length) return;
    setAplicando(true);
    setError('');
    try {
      const n = await aplicarResultados(
        resumen.map((r) => ({ id: r.fila.id, pj0: r.fila.pj, pts0: r.fila.puntos, dpj: r.dpj, dpts: r.dpts })),
        validas.map((l) => {
          const p = lectura!.partidos[l.partidoIdx];
          return {
            clave: l.clave!,
            fecha: fecha.trim(),
            detalle: { local: p.local, visitante: p.visitante, categoria: l.categoria, tipo: l.tipo, resultado: textoResultado(p.resultados[l.resIdx]) },
          };
        })
      );
      setHecho(`Listo: se cargaron ${validas.length} resultados (${n} filas de la tabla actualizadas).`);
      setLectura(null);
      setIncluidos(new Set());
      await recargar();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo cargar.');
    } finally {
      setAplicando(false);
    }
  };

  if (!getAdminToken()) {
    return <p className="p-6 text-slate-600">Volvé a iniciar sesión en el panel para usar esta sección.</p>;
  }

  return (
    <div className="space-y-5 max-w-5xl">
      <div>
        <h1 className="text-2xl font-bold text-navy-900 flex items-center gap-2">
          <Sparkles className="text-green-600" size={22} /> Cargar resultados con foto
        </h1>
        <p className="text-sm text-slate-500 mt-1">
          Subí la foto de la planilla, revisá lo que leyó la IA y confirmá. Nada se carga en la tabla hasta que confirmes.
        </p>
      </div>

      {/* Paso 1 */}
      <section className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 space-y-3">
        <div className="grid gap-3 sm:grid-cols-3">
          <label className="text-sm">
            <span className="block text-xs font-semibold text-slate-500 mb-1">Liga</span>
            <select className="w-full border border-slate-300 rounded-xl px-3 py-2.5" value={ligaId} onChange={(e) => { setLigaId(Number(e.target.value)); setGrupoIdx(-1); setLectura(null); }}>
              {leagues.map((l) => (
                <option key={l.id} value={l.id}>{l.name}</option>
              ))}
            </select>
          </label>
          <label className="text-sm">
            <span className="block text-xs font-semibold text-slate-500 mb-1">Planilla de</span>
            <select className="w-full border border-slate-300 rounded-xl px-3 py-2.5" value={grupoIdx} onChange={(e) => { setGrupoIdx(Number(e.target.value)); setLectura(null); }} disabled={!grupos.length}>
              <option value={-1}>Detectar automáticamente</option>
              {grupos.map((g, i) => (
                <option key={g.nombre} value={i}>{g.nombre}</option>
              ))}
            </select>
          </label>
          <label className="text-sm">
            <span className="block text-xs font-semibold text-slate-500 mb-1">Fecha</span>
            <input className="w-full border border-slate-300 rounded-xl px-3 py-2.5" placeholder="Ej: Fecha 9" value={fecha} onChange={(e) => setFecha(e.target.value)} />
          </label>
        </div>
        <label className={'flex items-center justify-center gap-2 w-full rounded-xl py-3.5 font-semibold cursor-pointer transition-colors ' + (leyendo || !datos ? 'bg-slate-100 text-slate-400' : 'bg-navy-900 text-white hover:bg-navy-800')}>
          {leyendo ? <Loader2 className="animate-spin" size={18} /> : <Camera size={18} />}
          {leyendo ? 'Leyendo planilla… (puede tardar un minuto)' : lectura ? 'Agregar otra foto de la misma planilla' : 'Subir foto(s) de la planilla'}
          <input type="file" accept="image/*" multiple className="hidden" onChange={elegirFotos} disabled={leyendo || !datos} />
        </label>
        {error && <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm">{error}</div>}
        {hecho && (
          <div className="p-3 rounded-xl bg-green-50 border border-green-200 text-green-800 text-sm flex gap-2">
            <CheckCircle2 size={18} className="flex-shrink-0" /> {hecho}
          </div>
        )}
      </section>

      {/* Paso 2: partidos leídos */}
      {lectura && (
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-bold text-slate-900">Partidos leídos ({lectura.partidos.length})</h2>
            <button onClick={() => { setLectura(null); setIncluidos(new Set()); }} className="text-sm text-slate-500 flex items-center gap-1 hover:text-slate-800">
              <RotateCcw size={14} /> Empezar de nuevo
            </button>
          </div>
          <p className="text-xs text-slate-500">
            Destildá lo que no quieras cargar. Los resaltados en amarillo en la planilla vienen destildados. Podés corregir números y equipos.
          </p>
          {lectura.partidos.map((p, pi) => (
            <div key={pi} className={'bg-white rounded-2xl border p-3 sm:p-4 ' + (p.resaltado ? 'border-yellow-300 bg-yellow-50/40' : 'border-slate-200')}>
              <div className="flex flex-wrap items-center gap-2 mb-2">
                {(['local', 'visitante'] as const).map((lado, i) => (
                  <React.Fragment key={lado}>
                    {i === 1 && <span className="text-xs font-bold text-slate-400">VS</span>}
                    <select
                      value={equiposGrupo.find((e) => norm(e) === norm(p[lado])) || p[lado]}
                      onChange={(e) => editarEquipo(pi, lado, e.target.value)}
                      className={'font-semibold text-sm border rounded-lg px-2 py-1.5 ' + (equiposGrupo.some((e) => norm(e) === norm(p[lado])) ? 'border-slate-200' : 'border-red-400 text-red-700')}
                    >
                      {!equiposGrupo.some((e) => norm(e) === norm(p[lado])) && <option value={p[lado]}>{p[lado]} (?)</option>}
                      {equiposGrupo.map((e) => (
                        <option key={e} value={e}>{e}</option>
                      ))}
                    </select>
                  </React.Fragment>
                ))}
                {p.resaltado && <span className="text-[11px] font-bold text-yellow-800 bg-yellow-100 px-2 py-0.5 rounded-full">Resaltado (ya cargado)</span>}
                {p.notas && <span className="text-xs text-slate-500">· {p.notas}</span>}
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-[11px] uppercase text-slate-500">
                      <th className="w-8"></th>
                      <th className="text-left py-1">Categoría</th>
                      <th className="text-center">Local</th>
                      <th className="text-center">Visit.</th>
                      <th className="text-center">Pts</th>
                      <th className="text-left">Estado</th>
                    </tr>
                  </thead>
                  <tbody>
                    {p.resultados.map((r, ri) => {
                      const l = lineas.find((x) => x.partidoIdx === pi && x.resIdx === ri);
                      const k = keyDe(pi, ri);
                      const cajita = (valor: number | null, campo: keyof ResultadoLeido) => (
                        <input
                          inputMode="numeric"
                          className="w-9 text-center border border-slate-200 rounded px-1 py-0.5"
                          value={valor ?? ''}
                          onChange={(e) => editarResultado(pi, ri, { [campo]: num(e.target.value) } as Partial<ResultadoLeido>)}
                        />
                      );
                      return (
                        <tr key={ri} className={'border-t border-slate-100 ' + (r.dudoso ? 'bg-orange-50' : '')}>
                          <td className="py-1.5">
                            <input type="checkbox" className="w-4 h-4" disabled={!!l?.problema} checked={!l?.problema && incluidos.has(k)} onChange={() => toggle(k)} />
                          </td>
                          <td className="py-1.5">
                            <select
                              className={'border rounded px-1 py-0.5 ' + (categoriasGrupo.some((c) => norm(c) === norm(r.categoria)) ? 'border-slate-200' : 'border-red-400')}
                              value={categoriasGrupo.find((c) => norm(c) === norm(r.categoria)) || r.categoria}
                              onChange={(e) => editarResultado(pi, ri, { categoria: e.target.value })}
                            >
                              {!categoriasGrupo.some((c) => norm(c) === norm(r.categoria)) && <option value={r.categoria}>{r.categoria} (?)</option>}
                              {categoriasGrupo.map((c) => (
                                <option key={c} value={c}>{c}</option>
                              ))}
                            </select>
                            {r.tipo === 'revancha' && <span className="ml-1 text-[11px] font-semibold text-navy-700">revancha</span>}
                          </td>
                          <td className="text-center whitespace-nowrap">
                            {r.wo ? (r.wo === 'local' ? 'W.O. ✓' : 'W.O.') : <>{cajita(r.goles_local, 'goles_local')}<span className="text-slate-400">(</span>{cajita(r.penales_local, 'penales_local')}<span className="text-slate-400">)</span></>}
                          </td>
                          <td className="text-center whitespace-nowrap">
                            {r.wo ? (r.wo === 'visitante' ? 'W.O. ✓' : 'W.O.') : <>{cajita(r.goles_visitante, 'goles_visitante')}<span className="text-slate-400">(</span>{cajita(r.penales_visitante, 'penales_visitante')}<span className="text-slate-400">)</span></>}
                          </td>
                          <td className="text-center font-bold text-navy-900 whitespace-nowrap">{l?.puntos ? `${l.puntos.local} - ${l.puntos.visitante}` : '-'}</td>
                          <td className="text-xs">
                            {l?.problema ? (
                              <span className="text-red-600 flex items-center gap-1"><AlertTriangle size={12} /> {l.problema}</span>
                            ) : r.dudoso ? (
                              <span className="text-orange-600">Revisar: no se leía claro</span>
                            ) : (
                              <span className="text-green-700">OK</span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          ))}
        </section>
      )}

      {/* Paso 3: antes → después */}
      {lectura && (
        <section className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5">
          <h2 className="font-bold text-slate-900 mb-3">Cómo queda la tabla ({resumen.length} filas)</h2>
          {resumen.length === 0 ? (
            <p className="text-sm text-slate-500">No hay resultados tildados para cargar.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-[11px] uppercase text-slate-500 text-left">
                    <th className="py-1">Equipo</th>
                    <th>Zona</th>
                    <th>Cat.</th>
                    <th className="text-center">PJ</th>
                    <th className="text-center">Puntos</th>
                  </tr>
                </thead>
                <tbody>
                  {[...resumen]
                    .sort((a, b) => a.fila.zona_id - b.fila.zona_id || a.fila.equipo_nombre.localeCompare(b.fila.equipo_nombre) || a.fila.categoria_id - b.fila.categoria_id)
                    .map(({ fila, dpj, dpts }) => (
                      <tr key={fila.id} className="border-t border-slate-100">
                        <td className="py-1.5 font-semibold">{fila.equipo_nombre}</td>
                        <td className="text-xs text-slate-500">{nombreZona(fila.zona_id)}</td>
                        <td>{nombreCat(fila.categoria_id)}</td>
                        <td className="text-center whitespace-nowrap">{fila.pj} → <b>{fila.pj + dpj}</b></td>
                        <td className="text-center whitespace-nowrap">{fila.puntos} → <b>{fila.puntos + dpts}</b> <span className="text-green-700 text-xs">(+{dpts})</span></td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          )}
          <button
            onClick={confirmar}
            disabled={aplicando || resumen.length === 0}
            className="mt-4 w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-green-500 hover:bg-green-400 text-green-950 font-bold disabled:opacity-50"
          >
            {aplicando ? <Loader2 className="animate-spin" size={18} /> : <CheckCircle2 size={18} />}
            Confirmar y cargar en la tabla
          </button>
        </section>
      )}
    </div>
  );
};

export default CargarResultadosPage;
