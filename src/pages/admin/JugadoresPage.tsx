import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertTriangle, Check, CreditCard, FileImage, Loader2, Pencil, Printer, Save, Search, X } from 'lucide-react';
import { descargarCarnetPdf, descargarCarnetsPdf, generarFrenteCarnet } from '../../utils/carnet';
import { useAuth } from '../../contexts/AuthContext';
import { EscuelaAdmin, EscuelasError, LIGAS_ESCUELAS, JugadorAdmin, adminBuscarJugadores, adminCorregirJugador, adminFotosEscuela, adminImagenesJugador, adminRevisarJugador, listarEscuelas } from '../../services/escuelasService';

const inputCls = 'w-full border border-gray-300 rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500';
const fmt = (f: string) => f.split('-').reverse().join('/');

// Verde = aprobado, rojo = pendiente, ámbar = en revisión del admin, gris = rechazado
const etiqueta = (j: JugadorAdmin) => (j.revision_admin ? 'En revisión' : j.estado);
const colorFila = (j: JugadorAdmin) =>
  j.revision_admin
    ? 'bg-amber-50 border-amber-200 border-l-amber-500'
    : j.estado === 'aprobado'
      ? 'bg-green-50 border-green-200 border-l-green-500'
      : j.estado === 'pendiente'
        ? 'bg-red-50 border-red-200 border-l-red-500'
        : 'bg-gray-50 border-gray-200 border-l-gray-400';
const colorEtiqueta = (j: JugadorAdmin) =>
  j.revision_admin
    ? 'bg-amber-200 text-amber-900'
    : j.estado === 'aprobado'
      ? 'bg-green-600 text-white'
      : j.estado === 'pendiente'
        ? 'bg-red-600 text-white'
        : 'bg-gray-300 text-gray-700';

/** Solo el admin puede corregir el DNI y la fecha de nacimiento de un jugador. */
const JugadoresPage: React.FC = () => {
  const { logout } = useAuth();
  const navigate = useNavigate();
  const [q, setQ] = useState('');
  const [lista, setLista] = useState<JugadorAdmin[]>([]);
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState('');
  const [aviso, setAviso] = useState('');
  const [editando, setEditando] = useState<{ id: number; nombre: string; apellido: string; dni: string; fecha: string } | null>(null);
  const [guardando, setGuardando] = useState(false);
  const [escuelas, setEscuelas] = useState<EscuelaAdmin[]>([]);
  const [escuelaId, setEscuelaId] = useState<number | null>(null);
  const [ligaId, setLigaId] = useState<number | null>(null);
  const [viendo, setViendo] = useState<{ jugador: JugadorAdmin; documento: string | null; foto: string | null } | null>(null);
  const [abriendo, setAbriendo] = useState<number | null>(null);
  const [soloRevision, setSoloRevision] = useState(false);
  const [pendientesRevision, setPendientesRevision] = useState(0);
  const [revisando, setRevisando] = useState<{ jugador: JugadorAdmin; documento: string | null; foto: string | null; nombre: string; apellido: string; dni: string; fecha: string } | null>(null);
  const [resolviendo, setResolviendo] = useState(false);
  const [imprimiendo, setImprimiendo] = useState<string | null>(null);
  const [imprimiendoUno, setImprimiendoUno] = useState<number | null>(null);

  const manejarError = (e: unknown) => {
    if (e instanceof EscuelasError && e.code === 'SESION_INVALIDA') {
      logout();
      navigate('/admin/login');
      return;
    }
    setError(e instanceof Error ? e.message : 'Ocurrió un error.');
  };

  const contarRevision = () =>
    adminBuscarJugadores('', null, true)
      .then((l) => setPendientesRevision(l.length))
      .catch(() => {});

  const buscar = async (texto = q, esc = escuelaId, rev = soloRevision, liga = ligaId) => {
    setCargando(true);
    setError('');
    contarRevision();
    try {
      setLista(await adminBuscarJugadores(texto, esc, rev, liga));
    } catch (e) {
      manejarError(e);
    } finally {
      setCargando(false);
    }
  };

  useEffect(() => {
    listarEscuelas()
      .then((e) => setEscuelas([...e].sort((a, b) => a.nombre.localeCompare(b.nombre))))
      .catch(manejarError);
    buscar('');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const verImagenes = async (j: JugadorAdmin) => {
    setAbriendo(j.id);
    setError('');
    try {
      const im = await adminImagenesJugador(j.id);
      setViendo({ jugador: j, ...im });
    } catch (e) {
      manejarError(e);
    } finally {
      setAbriendo(null);
    }
  };

  const abrirRevision = async (j: JugadorAdmin) => {
    setAbriendo(j.id);
    setError('');
    try {
      const im = await adminImagenesJugador(j.id);
      setRevisando({ jugador: j, ...im, nombre: j.nombre, apellido: j.apellido, dni: j.dni, fecha: j.fecha_nacimiento });
    } catch (e) {
      manejarError(e);
    } finally {
      setAbriendo(null);
    }
  };

  const resolver = async (aprobar: boolean) => {
    if (!revisando) return;
    const j = revisando.jugador;
    if (!aprobar && !window.confirm(`¿Rechazar la inscripción de ${j.nombre} ${j.apellido}?`)) return;
    setResolviendo(true);
    setError('');
    try {
      await adminRevisarJugador(j.id, aprobar, revisando);
      setAviso(aprobar ? `Listo: ${revisando.nombre} ${revisando.apellido} quedó aprobado.` : `Se rechazó la inscripción de ${j.nombre} ${j.apellido}.`);
      setRevisando(null);
      await buscar();
    } catch (e) {
      manejarError(e);
    } finally {
      setResolviendo(false);
    }
  };

  const nombreArchivo = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-zA-Z0-9]+/g, '-').toLowerCase();

  // Todos los aprobados de la escuela elegida, 4 carnets por hoja A4 (igual que el panel de la escuela)
  const imprimirEscuela = async () => {
    const esc = escuelas.find((e) => e.id === escuelaId);
    if (!esc) return;
    setError('');
    setAviso('');
    setImprimiendo('Buscando aprobados…');
    try {
      const todos = await adminBuscarJugadores('', esc.id);
      const aprobados = todos.filter((j) => j.estado === 'aprobado' && !j.revision_admin && j.dni).sort((a, b) => a.apellido.localeCompare(b.apellido));
      if (!aprobados.length) {
        setError(`${esc.nombre} no tiene jugadores aprobados para imprimir.`);
        return;
      }
      const fotos = await adminFotosEscuela(esc.id);
      const carnets: { frente: string; etiqueta: string }[] = [];
      for (const [i, j] of aprobados.entries()) {
        setImprimiendo(`Armando ${i + 1} de ${aprobados.length}…`);
        carnets.push({
          frente: await generarFrenteCarnet({ escuela: esc.nombre, apellido: j.apellido, nombre: j.nombre, fechaNacimiento: j.fecha_nacimiento, dni: j.dni, foto: fotos[String(j.id)] ?? null }),
          etiqueta: `${j.apellido}, ${j.nombre}`,
        });
      }
      setImprimiendo('Generando PDF…');
      await descargarCarnetsPdf(carnets, `carnets-${nombreArchivo(esc.nombre)}`);
      setAviso(`Listo: se descargó el PDF con ${carnets.length} carnet${carnets.length === 1 ? '' : 's'} de ${esc.nombre}.`);
    } catch (e) {
      manejarError(e);
    } finally {
      setImprimiendo(null);
    }
  };

  // Un solo carnet (por si se pierde o hay que reimprimir)
  const imprimirUno = async (j: JugadorAdmin) => {
    setImprimiendoUno(j.id);
    setError('');
    try {
      const { foto } = await adminImagenesJugador(j.id);
      const frente = await generarFrenteCarnet({ escuela: j.escuela, apellido: j.apellido, nombre: j.nombre, fechaNacimiento: j.fecha_nacimiento, dni: j.dni, foto });
      await descargarCarnetPdf(frente, `carnet-${nombreArchivo(`${j.apellido}-${j.nombre}`)}`);
    } catch (e) {
      manejarError(e);
    } finally {
      setImprimiendoUno(null);
    }
  };

  const guardar = async () => {
    if (!editando) return;
    setGuardando(true);
    setError('');
    try {
      await adminCorregirJugador(editando.id, editando);
      setAviso(`Se corrigieron los datos de ${editando.nombre} ${editando.apellido}.`);
      setEditando(null);
      await buscar();
    } catch (e) {
      manejarError(e);
    } finally {
      setGuardando(false);
    }
  };

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Jugadores</h1>
        <p className="text-sm text-gray-500 mt-1">
          El DNI y la fecha de nacimiento salen del DNI o del carnet del año pasado, y ni los padres ni las escuelas los pueden cambiar.
          Si hay un error, corregilo acá.
        </p>
      </div>

      {viendo && (
        <div className="fixed inset-0 z-[60] bg-black/75 flex items-center justify-center p-3" onClick={() => setViendo(null)}>
          <div className="w-full max-w-3xl bg-white rounded-2xl p-4 space-y-3 max-h-[92vh] overflow-auto" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="font-bold text-gray-900">{viendo.jugador.apellido}, {viendo.jugador.nombre}</p>
                <p className="text-sm text-gray-500">{viendo.jugador.escuela} · DNI {viendo.jugador.dni} · {fmt(viendo.jugador.fecha_nacimiento)}</p>
              </div>
              <button onClick={() => setViendo(null)} className="p-1.5 rounded-full hover:bg-gray-100" aria-label="Cerrar"><X /></button>
            </div>
            <div className="grid gap-3 sm:grid-cols-[1fr_180px]">
              <div>
                <p className="text-xs font-semibold text-gray-500 mb-1">Documento que subió el padre ({viendo.jugador.origen_datos === 'carnet' ? 'carnet' : 'DNI'})</p>
                {viendo.documento ? (
                  <a href={viendo.documento} target="_blank" rel="noreferrer">
                    <img src={viendo.documento} alt="Documento" className="w-full max-h-[70vh] object-contain rounded-lg border border-gray-200 bg-gray-50" />
                  </a>
                ) : (
                  <p className="text-sm text-gray-500 bg-gray-50 rounded-lg p-4">No subió foto del documento.</p>
                )}
              </div>
              <div>
                <p className="text-xs font-semibold text-gray-500 mb-1">Foto del jugador</p>
                {viendo.foto ? (
                  <img src={viendo.foto} alt="Foto del jugador" className="w-full rounded-lg border border-gray-200" />
                ) : (
                  <p className="text-sm text-gray-500 bg-gray-50 rounded-lg p-4">Sin foto.</p>
                )}
              </div>
            </div>
            <p className="text-xs text-gray-400">Tocá el documento para abrirlo en grande.</p>
          </div>
        </div>
      )}

      {revisando && (
        <div className="fixed inset-0 z-[60] bg-black/75 flex items-center justify-center p-3" onClick={() => !resolviendo && setRevisando(null)}>
          <div className="w-full max-w-4xl bg-white rounded-2xl p-4 space-y-3 max-h-[94vh] overflow-auto" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="font-bold text-gray-900">Revisar inscripción · {revisando.jugador.escuela}</p>
                <p className="text-sm text-gray-500">Mirá el carnet, completá o corregí el DNI y la fecha, y aprobá o rechazá.</p>
              </div>
              <button onClick={() => setRevisando(null)} className="p-1.5 rounded-full hover:bg-gray-100" aria-label="Cerrar"><X /></button>
            </div>
            <div className="grid gap-4 md:grid-cols-[1fr_280px]">
              <div>
                {revisando.documento ? (
                  <a href={revisando.documento} target="_blank" rel="noreferrer">
                    <img src={revisando.documento} alt="Documento" className="w-full max-h-[65vh] object-contain rounded-lg border border-gray-200 bg-gray-50" />
                  </a>
                ) : (
                  <p className="text-sm text-gray-500 bg-gray-50 rounded-lg p-4">No hay foto del documento.</p>
                )}
              </div>
              <div className="space-y-2">
                {revisando.foto && <img src={revisando.foto} alt="Foto del jugador" className="w-24 h-24 object-cover rounded-lg border border-gray-200" />}
                <label className="block text-xs text-gray-500">Nombre<input className={inputCls} value={revisando.nombre} onChange={(e) => setRevisando({ ...revisando, nombre: e.target.value })} /></label>
                <label className="block text-xs text-gray-500">Apellido<input className={inputCls} value={revisando.apellido} onChange={(e) => setRevisando({ ...revisando, apellido: e.target.value })} /></label>
                <label className="block text-xs text-gray-500">DNI<input className={inputCls} inputMode="numeric" value={revisando.dni} onChange={(e) => setRevisando({ ...revisando, dni: e.target.value })} /></label>
                <label className="block text-xs text-gray-500">Fecha de nacimiento<input type="date" className={inputCls} value={revisando.fecha} onChange={(e) => setRevisando({ ...revisando, fecha: e.target.value })} /></label>
                <div className="flex gap-2 pt-1">
                  <button type="button" disabled={resolviendo} onClick={() => resolver(false)} className="flex-1 inline-flex items-center justify-center gap-1 text-sm px-3 py-2 rounded-md border border-red-300 text-red-700 disabled:opacity-50">
                    <X size={15} /> Rechazar
                  </button>
                  <button type="button" disabled={resolviendo || !revisando.dni || !revisando.fecha} onClick={() => resolver(true)} className="flex-1 inline-flex items-center justify-center gap-1 text-sm px-3 py-2 rounded-md bg-green-600 text-white disabled:opacity-50">
                    {resolviendo ? <Loader2 size={15} className="animate-spin" /> : <Check size={15} />} Aprobar
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      <button
        type="button"
        onClick={() => {
          const v = !soloRevision;
          setSoloRevision(v);
          buscar(q, escuelaId, v);
        }}
        className={
          'w-full flex items-center justify-between gap-2 rounded-xl border px-4 py-3 text-sm font-semibold ' +
          (soloRevision ? 'bg-amber-100 border-amber-300 text-amber-900' : pendientesRevision ? 'bg-amber-50 border-amber-200 text-amber-900' : 'bg-white border-gray-200 text-gray-600')
        }
      >
        <span className="inline-flex items-center gap-2">
          <AlertTriangle size={16} /> Pendientes de revisión del admin (carnets que no se leyeron bien)
        </span>
        <span className="rounded-full bg-white/70 px-2.5 py-0.5">{soloRevision ? 'Ver todos' : pendientesRevision}</span>
      </button>

      <div className="grid grid-cols-3 gap-2">
        {[{ id: null as number | null, nombre: 'Todas las ligas' }, ...LIGAS_ESCUELAS].map((l) => (
          <button
            key={String(l.id)}
            type="button"
            onClick={() => {
              setLigaId(l.id);
              setEscuelaId(null);
              buscar(q, null, soloRevision, l.id);
            }}
            className={
              'rounded-lg border py-2 px-2 text-sm font-semibold ' +
              (ligaId === l.id ? 'bg-navy-900 text-white border-navy-900' : 'bg-white text-gray-700 border-gray-300 hover:bg-gray-50')
            }
          >
            {l.nombre}
          </button>
        ))}
      </div>

      <select
        className={inputCls}
        value={escuelaId ?? ''}
        onChange={(e) => {
          const id = e.target.value ? Number(e.target.value) : null;
          setEscuelaId(id);
          buscar(q, id, soloRevision, ligaId);
        }}
      >
        <option value="">{ligaId ? `Todas las escuelas de ${LIGAS_ESCUELAS.find((l) => l.id === ligaId)?.nombre}` : 'Todas las escuelas'}</option>
        {escuelas.filter((e) => !ligaId || e.liga_id === ligaId).map((e) => (
          <option key={e.id} value={e.id}>{e.nombre}{!ligaId ? ` · ${e.liga_id === 2 ? 'LIFUFE' : 'Participando'}` : ''}</option>
        ))}
      </select>

      {escuelaId && (
        <button
          type="button"
          onClick={imprimirEscuela}
          disabled={!!imprimiendo}
          className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-green-600 hover:bg-green-500 text-white font-semibold px-4 py-3 text-sm disabled:opacity-60"
        >
          {imprimiendo ? <Loader2 size={17} className="animate-spin" /> : <Printer size={17} />}
          {imprimiendo ?? `Imprimir carnets aprobados de ${escuelas.find((e) => e.id === escuelaId)?.nombre ?? ''} (PDF, 4 por hoja)`}
        </button>
      )}

      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          buscar();
        }}
      >
        <input className={inputCls} placeholder="Buscar por nombre, apellido, DNI o escuela" value={q} onChange={(e) => setQ(e.target.value)} />
        <button className="inline-flex items-center gap-1 bg-navy-900 text-white rounded-md px-4 text-sm font-semibold">
          <Search size={16} /> Buscar
        </button>
      </form>

      {error && <p className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-md px-3 py-2">{error}</p>}
      {aviso && <p className="text-sm text-green-700 bg-green-50 border border-green-200 rounded-md px-3 py-2">{aviso}</p>}

      {cargando ? (
        <p className="text-sm text-gray-500">Buscando…</p>
      ) : !lista.length ? (
        <p className="text-sm text-gray-500">No hay jugadores para mostrar.</p>
      ) : (
        <div className="space-y-2">
          {lista.map((j) =>
            editando?.id === j.id ? (
              <div key={j.id} className="bg-white border border-primary-200 rounded-xl p-4 space-y-3">
                <p className="text-xs font-semibold text-gray-500">{j.escuela}</p>
                <div className="grid gap-2 sm:grid-cols-2">
                  <label className="text-xs text-gray-500">Nombre<input className={inputCls} value={editando.nombre} onChange={(e) => setEditando({ ...editando, nombre: e.target.value })} /></label>
                  <label className="text-xs text-gray-500">Apellido<input className={inputCls} value={editando.apellido} onChange={(e) => setEditando({ ...editando, apellido: e.target.value })} /></label>
                  <label className="text-xs text-gray-500">DNI<input className={inputCls} inputMode="numeric" value={editando.dni} onChange={(e) => setEditando({ ...editando, dni: e.target.value })} /></label>
                  <label className="text-xs text-gray-500">Fecha de nacimiento<input type="date" className={inputCls} value={editando.fecha} onChange={(e) => setEditando({ ...editando, fecha: e.target.value })} /></label>
                </div>
                <div className="flex gap-2 justify-end">
                  <button type="button" onClick={() => setEditando(null)} className="inline-flex items-center gap-1 text-sm px-3 py-2 rounded-md border border-gray-300">
                    <X size={15} /> Cancelar
                  </button>
                  <button type="button" disabled={guardando} onClick={guardar} className="inline-flex items-center gap-1 text-sm px-3 py-2 rounded-md bg-primary-600 text-white disabled:opacity-50">
                    <Save size={15} /> {guardando ? 'Guardando…' : 'Guardar'}
                  </button>
                </div>
              </div>
            ) : (
              <div key={j.id} className={"border border-l-4 rounded-xl p-4 flex items-start justify-between gap-3 " + colorFila(j)}>
                <div className="min-w-0">
                  <p className="font-semibold text-gray-900 flex flex-wrap items-center gap-2">
                    {j.apellido}, {j.nombre}
                    <span className={'text-[11px] font-bold uppercase rounded-full px-2 py-0.5 ' + colorEtiqueta(j)}>{etiqueta(j)}</span>
                  </p>
                  <p className="text-sm text-gray-500">
                    {j.escuela} · {j.dni ? `DNI ${j.dni} · ${fmt(j.fecha_nacimiento)}` : 'sin DNI ni fecha'} · {j.origen_datos === 'carnet' ? 'del carnet' : 'del DNI'}
                  </p>
                  {j.revision_admin && (
                    <p className="mt-1 mr-1 inline-flex items-center gap-1 text-xs font-semibold text-amber-900 bg-amber-100 border border-amber-300 rounded-md px-2 py-0.5">
                      <AlertTriangle size={12} /> Pendiente de revisión del admin
                    </p>
                  )}
                  {j.fecha_carnet && j.fecha_carnet !== j.fecha_nacimiento && (
                    <p className="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-amber-800 bg-amber-50 border border-amber-200 rounded-md px-2 py-0.5">
                      <AlertTriangle size={12} /> El carnet anterior dice {fmt(j.fecha_carnet)}
                    </p>
                  )}
                </div>
                <div className="flex-shrink-0 flex flex-col sm:flex-row gap-1.5">
                {j.revision_admin && (
                  <button
                    type="button"
                    disabled={abriendo === j.id}
                    onClick={() => abrirRevision(j)}
                    className="inline-flex items-center gap-1 text-sm px-3 py-1.5 rounded-md bg-amber-500 text-white font-semibold disabled:opacity-50"
                  >
                    {abriendo === j.id ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />} Revisar
                  </button>
                )}
                {j.estado === 'aprobado' && !j.revision_admin && j.dni && (
                  <button
                    type="button"
                    disabled={imprimiendoUno === j.id}
                    title="Descargar el carnet de este jugador para imprimir"
                    onClick={() => imprimirUno(j)}
                    className="inline-flex items-center gap-1 text-sm px-3 py-1.5 rounded-md border border-green-300 text-green-800 bg-white hover:bg-green-50 disabled:opacity-50"
                  >
                    {imprimiendoUno === j.id ? <Loader2 size={14} className="animate-spin" /> : <CreditCard size={14} />} Carnet
                  </button>
                )}
                <button
                  type="button"
                  disabled={!j.tiene_documento || abriendo === j.id}
                  title={j.tiene_documento ? 'Ver la foto del DNI o carnet' : 'No subió foto del documento'}
                  onClick={() => verImagenes(j)}
                  className="inline-flex items-center gap-1 text-sm px-3 py-1.5 rounded-md border border-gray-300 hover:bg-gray-50 disabled:opacity-40"
                >
                  {abriendo === j.id ? <Loader2 size={14} className="animate-spin" /> : <FileImage size={14} />} Documento
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAviso('');
                    setEditando({ id: j.id, nombre: j.nombre, apellido: j.apellido, dni: j.dni, fecha: j.fecha_nacimiento });
                  }}
                  className="flex-shrink-0 inline-flex items-center gap-1 text-sm px-3 py-1.5 rounded-md border border-gray-300 hover:bg-gray-50"
                >
                  <Pencil size={14} /> Corregir
                </button>
                </div>
              </div>
            )
          )}
        </div>
      )}
    </div>
  );
};

export default JugadoresPage;
