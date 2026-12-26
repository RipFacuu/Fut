import React, { useEffect, useMemo, useState } from 'react';
import { Check, X, LogOut, Search, Phone, School, User, Trash2, CreditCard, HeartPulse, AlertTriangle, FileImage, ChevronDown, ChevronLeft, ChevronRight, Globe, ShieldCheck, Pencil, Save, Bell } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { descargarListaMundialito } from '../utils/listaMundialito';
import { antecedentesPositivos, descargarFichaPdf, tieneAlertaMedica } from '../utils/fichaMedica';
import {
  EscuelaSession,
  EscuelasError,
  EstadoJugador,
  Jugador,
  actualizarJugador,
  escuelaLogin,
  escuelaLogout,
  fotosEscuela,
  eliminarJugador,
  getEscuelaSession,
  listarJugadores,
  urlDocumento,
  adminCorregirJugador,
  escuelaMarcarVistos,
  cuotasEscuela,
  marcarCuota,
} from '../services/escuelasService';
import { cn } from '../utils/cn';
import CarnetModal from '../components/CarnetModal';
import { DatosCarnet } from '../utils/carnet';

const inputCls =
  'w-full bg-white border border-slate-300 rounded-xl px-3.5 py-3 text-[15px] text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-navy-500 focus:ring-2 focus:ring-navy-100';

// A revisar: cargado sin DNI, o la fecha del carnet viejo no coincide con la del DNI
const aRevisar = (j: Jugador) => !!j.revision_admin || !j.verificado || (!!j.fecha_carnet && j.fecha_carnet !== j.fecha_nacimiento);

const ESTADOS: { key: EstadoJugador | 'todos' | 'mundialito' | 'sin_verificar'; label: string }[] = [
  { key: 'pendiente', label: 'Pendientes' },
  { key: 'aprobado', label: 'Aprobados' },
  { key: 'rechazado', label: 'Rechazados' },
  { key: 'todos', label: 'Todos' },
  { key: 'mundialito', label: 'Mundialito' },
  { key: 'sin_verificar', label: 'A revisar' },
];

const MESES = ['ENE', 'FEB', 'MAR', 'ABR', 'MAY', 'JUN', 'JUL', 'AGO', 'SEP', 'OCT', 'NOV', 'DIC'];
// En diciembre ya se trabaja con la temporada siguiente
const anioInicial = () => (new Date().getMonth() === 11 ? new Date().getFullYear() + 1 : new Date().getFullYear());

const badge: Record<EstadoJugador, string> = {
  pendiente: 'bg-yellow-100 text-yellow-800',
  aprobado: 'bg-green-100 text-green-700',
  rechazado: 'bg-red-100 text-red-700',
};

const formatoFecha = (iso: string) => {
  const [a, m, d] = iso.slice(0, 10).split('-');
  return `${d}/${m}/${a}`;
};

// ---------------- Login ----------------
const LoginEscuela: React.FC<{ onLogin: (s: EscuelaSession) => void }> = ({ onLogin }) => {
  const [usuario, setUsuario] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [cargando, setCargando] = useState(false);

  const enviar = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setCargando(true);
    try {
      onLogin(await escuelaLogin(usuario, password));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Ocurrió un error.');
    } finally {
      setCargando(false);
    }
  };

  return (
    <div className="container mx-auto px-4 py-10 sm:py-16 max-w-sm min-h-[65vh]">
      <form onSubmit={enviar} className="anim-fade-up bg-white rounded-2xl p-6 space-y-4 shadow-[0_1px_2px_rgba(15,23,42,.06),0_12px_32px_rgba(15,23,42,.08)]">
        <div className="text-center mb-2">
          <div className="mx-auto w-14 h-14 rounded-2xl bg-navy-900 text-green-400 flex items-center justify-center mb-3">
            <School size={28} />
          </div>
          <h1 className="font-display text-3xl font-extrabold uppercase text-navy-900 tracking-wide leading-none">Ingreso escuelas / clubes</h1>
          <p className="text-sm text-slate-500 mt-2">Ingresá con el usuario que te dio la liga.</p>
        </div>
        <input
          className={inputCls}
          placeholder="Usuario"
          autoCapitalize="none"
          value={usuario}
          onChange={(e) => setUsuario(e.target.value)}
          required
        />
        <input
          className={inputCls}
          type="password"
          placeholder="Contraseña"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
        />
        {error && <div className="p-3 rounded-lg bg-red-50 text-red-700 text-sm">{error}</div>}
        <button
          disabled={cargando}
          className="w-full bg-navy-900 hover:bg-navy-800 text-white font-bold py-3.5 rounded-xl disabled:opacity-50 transition-colors"
        >
          {cargando ? 'Ingresando…' : 'Ingresar'}
        </button>
      </form>
    </div>
  );
};

// ---------------- Toggle ----------------
const Toggle: React.FC<{ label: string; valor: boolean; onChange: () => void; disabled?: boolean }> = ({
  label,
  valor,
  onChange,
  disabled,
}) => (
  <button
    type="button"
    disabled={disabled}
    onClick={onChange}
    className={cn(
      'px-2.5 py-1 rounded-full text-xs font-medium border transition-colors disabled:opacity-50',
      valor ? 'bg-green-600 text-white border-green-600' : 'bg-white text-gray-600 border-gray-300'
    )}
  >
    {valor ? '✓ ' : ''}
    {label}
  </button>
);

// ---------------- Panel ----------------
const PanelEscuela: React.FC<{ session: EscuelaSession; onSalir: () => void }> = ({ session, onSalir }) => {
  const [jugadores, setJugadores] = useState<Jugador[]>([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState('');
  const [filtro, setFiltro] = useState<EstadoJugador | 'todos' | 'mundialito' | 'sin_verificar'>('pendiente');
  const [anio, setAnio] = useState(anioInicial);
  const [cuotas, setCuotas] = useState<Record<number, number[]>>({});
  const [abiertas, setAbiertas] = useState<Set<number>>(new Set());
  const [marcando, setMarcando] = useState<string | null>(null);
  const [confirmarCuota, setConfirmarCuota] = useState<{ j: Jugador; mes: number } | null>(null);

  useEffect(() => {
    cuotasEscuela(anio).then(setCuotas).catch(() => setCuotas({}));
  }, [anio]);

  const alternarCuota = async (j: Jugador, mes: number) => {
    const pagada = !(cuotas[j.id] || []).includes(mes);
    const clave = `${j.id}-${mes}`;
    setMarcando(clave);
    setCuotas((c) => ({ ...c, [j.id]: pagada ? [...(c[j.id] || []), mes] : (c[j.id] || []).filter((m) => m !== mes) }));
    try {
      await marcarCuota(j.id, anio, mes, pagada);
    } catch (e) {
      setCuotas((c) => ({ ...c, [j.id]: !pagada ? [...(c[j.id] || []), mes] : (c[j.id] || []).filter((m) => m !== mes) }));
      manejarError(e);
    } finally {
      setMarcando(null);
    }
  };
  const [busqueda, setBusqueda] = useState('');
  const [ocupado, setOcupado] = useState<number | null>(null);
  const [fotos, setFotos] = useState<Record<string, string>>({});
  const [fotoGrande, setFotoGrande] = useState<string | null>(null);
  const [carnet, setCarnet] = useState<DatosCarnet | null>(null);

  const manejarError = (e: unknown) => {
    if (e instanceof EscuelasError && (e.code === 'SESION_INVALIDA' || e.code === 'ESCUELA_INACTIVA')) {
      onSalir();
      return;
    }
    setError(e instanceof Error ? e.message : 'Ocurrió un error.');
  };

  // Solo el admin: corregir DNI y fecha de nacimiento
  const [corrigiendo, setCorrigiendo] = useState<{ id: number; nombre: string; apellido: string; dni: string; fecha: string } | null>(null);
  const [guardandoCorr, setGuardandoCorr] = useState(false);
  const [errorCorr, setErrorCorr] = useState('');

  const cargar = async () => {
    setCargando(true);
    try {
      setJugadores(await listarJugadores());
      fotosEscuela().then(setFotos).catch(() => undefined);
    } catch (e) {
      manejarError(e);
    } finally {
      setCargando(false);
    }
  };

  useEffect(() => {
    cargar();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ---- Campanita: inscripciones nuevas que la escuela todavía no vio ----
  const nuevos = useMemo(
    () => jugadores.filter((j) => j.visto_escuela === false).sort((a, b) => b.created_at.localeCompare(a.created_at)),
    [jugadores]
  );
  const [avisosAbiertos, setAvisosAbiertos] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const idsConocidos = React.useRef<Set<number> | null>(null);

  // Revisa cada 45 s si entró alguien nuevo mientras el panel está abierto
  useEffect(() => {
    const revisar = async () => {
      try {
        const lista = await listarJugadores();
        const antes = idsConocidos.current;
        const llegados = antes ? lista.filter((j) => !antes.has(j.id)) : [];
        idsConocidos.current = new Set(lista.map((j) => j.id));
        if (antes && llegados.length) {
          setJugadores(lista);
          fotosEscuela().then(setFotos).catch(() => undefined);
          const texto = llegados.length === 1 ? `Nueva inscripción: ${llegados[0].nombre} ${llegados[0].apellido}` : `${llegados.length} inscripciones nuevas`;
          setToast(texto);
          setTimeout(() => setToast(null), 7000);
          try {
            if ('Notification' in window && Notification.permission === 'granted') new Notification('Liga · ' + session.nombre, { body: texto, icon: '/icon-192.png' });
          } catch {
            /* sin notificaciones del navegador */
          }
        }
      } catch {
        /* se reintenta en la próxima vuelta */
      }
    };
    revisar();
    const t = setInterval(revisar, 45000);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const abrirAvisos = () => {
    const abrir = !avisosAbiertos;
    setAvisosAbiertos(abrir);
    try {
      if (abrir && 'Notification' in window && Notification.permission === 'default') Notification.requestPermission();
    } catch {
      /* nada */
    }
  };
  const marcarVistos = async () => {
    setAvisosAbiertos(false);
    if (!nuevos.length || session.admin) return; // si entra el admin, no se las apaga a la escuela
    setJugadores((prev) => prev.map((j) => ({ ...j, visto_escuela: true })));
    try {
      await escuelaMarcarVistos();
    } catch {
      /* nada */
    }
  };

  const cambiar = async (
    j: Jugador,
    cambios: { estado?: EstadoJugador; carnet?: boolean; cuota?: boolean; seguro?: boolean; mundialito?: boolean }
  ) => {
    setOcupado(j.id);
    setError('');
    try {
      await actualizarJugador(j.id, cambios);
      setJugadores((prev) =>
        prev.map((x) =>
          x.id === j.id
            ? {
                ...x,
                estado: cambios.estado ?? x.estado,
                carnet: cambios.carnet ?? x.carnet,
                cuota_al_dia: cambios.cuota ?? x.cuota_al_dia,
                seguro_pago: cambios.seguro ?? x.seguro_pago,
                mundialito: cambios.mundialito ?? x.mundialito,
              }
            : x
        )
      );
    } catch (e) {
      manejarError(e);
    } finally {
      setOcupado(null);
    }
  };

  const eliminar = async (j: Jugador) => {
    if (!window.confirm(`¿Eliminar a ${j.nombre} ${j.apellido}? Se borran sus datos y su foto, y no se puede deshacer.`)) return;
    setOcupado(j.id);
    setError('');
    try {
      await eliminarJugador(j.id);
      setJugadores((prev) => prev.filter((x) => x.id !== j.id));
    } catch (e) {
      manejarError(e);
    } finally {
      setOcupado(null);
    }
  };

  const conteo = useMemo(() => {
    const c: Record<string, number> = { pendiente: 0, aprobado: 0, rechazado: 0, todos: jugadores.length, mundialito: 0, sin_verificar: 0 };
    jugadores.forEach((j) => {
      c[j.estado] += 1;
      if (j.mundialito) c.mundialito += 1;
      if (aRevisar(j)) c.sin_verificar += 1;
    });
    return c;
  }, [jugadores]);

  const visibles = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    return jugadores.filter(
      (j) =>
        (filtro === 'todos' || (filtro === 'mundialito' ? j.mundialito : filtro === 'sin_verificar' ? aRevisar(j) : j.estado === filtro)) &&
        (!q || `${j.nombre} ${j.apellido} ${j.dni}`.toLowerCase().includes(q))
    );
  }, [jugadores, filtro, busqueda]);

  return (
    <div className="max-w-5xl mx-auto">
      {confirmarCuota && (() => {
        const { j, mes } = confirmarCuota;
        const pagar = !(cuotas[j.id] || []).includes(mes);
        const nombreMes = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'][mes - 1];
        return (
          <div className="fixed inset-0 z-50 bg-black/40 flex items-end sm:items-center justify-center p-4 anim-fade-in" onClick={() => setConfirmarCuota(null)}>
            <div className="bg-white rounded-2xl w-full max-w-sm p-5 shadow-2xl anim-fade-up" onClick={(e) => e.stopPropagation()}>
              <p className="text-lg font-bold text-slate-900">¿Estás seguro?</p>
              <p className="text-slate-600 mt-2">
                Vas a marcar la cuota de <b className="capitalize">{nombreMes} {anio}</b> de <b>{j.apellido}, {j.nombre}</b> como{' '}
                <b className={pagar ? 'text-green-700' : 'text-red-600'}>{pagar ? 'PAGADA' : 'NO PAGADA'}</b>.
              </p>
              <div className="flex gap-2 mt-5">
                <button onClick={() => setConfirmarCuota(null)} className="flex-1 py-3 rounded-xl border border-slate-300 font-semibold text-slate-700">
                  Cancelar
                </button>
                <button
                  onClick={() => {
                    setConfirmarCuota(null);
                    alternarCuota(j, mes);
                  }}
                  className={cn('flex-1 py-3 rounded-xl font-bold text-white', pagar ? 'bg-green-600' : 'bg-red-600')}
                >
                  {pagar ? 'Sí, está pagada' : 'Sí, no está pagada'}
                </button>
              </div>
            </div>
          </div>
        );
      })()}
      {corrigiendo && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4" onClick={() => !guardandoCorr && setCorrigiendo(null)}>
          <div className="bg-white rounded-2xl w-full max-w-md p-5 space-y-3" onClick={(e) => e.stopPropagation()}>
            <h3 className="font-bold text-navy-900 text-lg">Corregir datos del jugador</h3>
            <p className="text-xs text-slate-500">Solo el administrador puede cambiar el DNI y la fecha de nacimiento.</p>
            <div className="grid gap-2 sm:grid-cols-2">
              <label className="text-xs text-slate-500">Nombre<input className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm" value={corrigiendo.nombre} onChange={(e) => setCorrigiendo({ ...corrigiendo, nombre: e.target.value })} /></label>
              <label className="text-xs text-slate-500">Apellido<input className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm" value={corrigiendo.apellido} onChange={(e) => setCorrigiendo({ ...corrigiendo, apellido: e.target.value })} /></label>
              <label className="text-xs text-slate-500">DNI<input inputMode="numeric" className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm" value={corrigiendo.dni} onChange={(e) => setCorrigiendo({ ...corrigiendo, dni: e.target.value })} /></label>
              <label className="text-xs text-slate-500">Fecha de nacimiento<input type="date" className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm" value={corrigiendo.fecha} onChange={(e) => setCorrigiendo({ ...corrigiendo, fecha: e.target.value })} /></label>
            </div>
            {errorCorr && <p className="text-sm text-red-700">{errorCorr}</p>}
            <div className="flex justify-end gap-2">
              <button className="px-3 py-2 text-sm rounded-lg border border-slate-300" disabled={guardandoCorr} onClick={() => setCorrigiendo(null)}>Cancelar</button>
              <button
                className="flex items-center gap-1 px-3 py-2 text-sm font-semibold rounded-lg bg-green-600 text-white disabled:opacity-50"
                disabled={guardandoCorr}
                onClick={async () => {
                  setGuardandoCorr(true);
                  setErrorCorr('');
                  try {
                    await adminCorregirJugador(corrigiendo.id, corrigiendo);
                    setCorrigiendo(null);
                    await cargar();
                  } catch (e) {
                    setErrorCorr(e instanceof Error ? e.message : 'No se pudo guardar.');
                  } finally {
                    setGuardandoCorr(false);
                  }
                }}
              >
                <Save size={15} /> {guardandoCorr ? 'Guardando…' : 'Guardar'}
              </button>
            </div>
          </div>
        </div>
      )}
      {toast && (
        <div className="fixed top-20 left-1/2 -translate-x-1/2 z-[70] anim-pop flex items-center gap-2 bg-amber-400 text-amber-950 font-semibold text-sm rounded-full px-4 py-2.5 shadow-lg" role="status">
          <Bell size={16} /> {toast}
        </div>
      )}
      {session.admin && (
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-sm text-amber-900">
          <span><b>Modo administrador:</b> estás viendo el panel de {session.nombre}.</span>
          <button onClick={onSalir} className="font-semibold underline">Volver al panel de admin</button>
        </div>
      )}
      <div className="-mt-4 sm:mt-0 bg-navy-900 text-white sm:rounded-2xl px-4 sm:px-6 py-5 mb-4 flex flex-wrap items-center gap-3">
        <div className="min-w-0">
          <p className="text-[11px] font-bold tracking-[0.18em] uppercase text-green-400">Lista de buena fe</p>
          <h1 className="font-display text-3xl sm:text-4xl font-extrabold uppercase text-white leading-none mt-1 tracking-wide">{session.nombre}</h1>
        </div>
        <div className="w-full sm:w-auto sm:ml-auto flex flex-wrap gap-2">
          <button
            onClick={() => descargarListaMundialito(session.nombre, jugadores.filter((j) => j.mundialito))}
            disabled={!jugadores.some((j) => j.mundialito)}
            title={jugadores.some((j) => j.mundialito) ? '' : 'Marcá primero a los jugadores con "Mundialito"'}
            className="flex items-center gap-1.5 px-3 py-2 text-sm font-semibold rounded-lg bg-white/10 hover:bg-white/15 text-white disabled:opacity-50"
          >
            <Globe size={16} /> Lista Mundialito
          </button>
          <div className="relative">
            <button
              onClick={abrirAvisos}
              aria-label="Inscripciones nuevas"
              className={'relative flex items-center gap-1.5 px-3 py-2 text-sm font-semibold rounded-lg text-white ' + (nuevos.length ? 'bg-amber-500 hover:bg-amber-400 text-navy-950' : 'bg-white/10 hover:bg-white/15')}
            >
              <Bell size={16} className={nuevos.length ? 'animate-[campana_1.2s_ease-in-out_infinite]' : ''} />
              {nuevos.length ? `${nuevos.length} nueva${nuevos.length === 1 ? '' : 's'}` : 'Avisos'}
            </button>
            {avisosAbiertos && (
              <div className="fixed inset-x-3 top-52 sm:absolute sm:inset-x-auto sm:top-auto sm:right-0 sm:mt-2 sm:w-80 bg-white text-slate-800 rounded-xl shadow-xl border border-slate-200 z-40 overflow-hidden anim-fade-in">
                <p className="px-4 py-3 font-bold text-navy-900 border-b border-slate-100">Inscripciones nuevas</p>
                {nuevos.length === 0 ? (
                  <p className="px-4 py-4 text-sm text-slate-500">No hay inscripciones nuevas. Te avisamos acá apenas se inscriba alguien.</p>
                ) : (
                  <>
                    <ul className="max-h-72 overflow-y-auto divide-y divide-slate-100">
                      {nuevos.map((j) => (
                        <li key={j.id} className="px-4 py-2.5">
                          <p className="font-semibold text-sm">{j.apellido}, {j.nombre}</p>
                          <p className="text-xs text-slate-500">
                            Se inscribió el {new Date(j.created_at).toLocaleString('es-AR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}
                          </p>
                        </li>
                      ))}
                    </ul>
                    <button onClick={marcarVistos} className="w-full px-4 py-3 text-sm font-semibold text-green-700 hover:bg-green-50 border-t border-slate-100">
                      Listo, ya las vi
                    </button>
                  </>
                )}
              </div>
            )}
          </div>
          <button onClick={onSalir} className="flex items-center gap-1.5 px-3 py-2 text-sm font-semibold rounded-lg bg-white/10 hover:bg-white/15 text-white">
            <LogOut size={16} /> Salir
          </button>
        </div>
      </div>

      <div className="px-3 sm:px-0">
      {/* Celular: todos los filtros a la vista en 2 filas de 3 (sin deslizar); compu: una fila */}
      <div className="grid grid-cols-3 gap-1.5 sm:flex sm:flex-wrap sm:gap-2 mb-3">
        {ESTADOS.map((e) => (
          <button
            key={e.key}
            onClick={() => setFiltro(e.key)}
            className={cn(
              'px-1.5 sm:px-3.5 py-2 rounded-full text-[13px] sm:text-sm font-semibold border whitespace-nowrap text-center',
              filtro === e.key ? 'bg-navy-900 text-white border-navy-900' : 'bg-white text-slate-700 border-slate-200'
            )}
          >
            {e.label} ({conteo[e.key]})
          </button>
        ))}
      </div>
      <div className="flex items-center gap-2 mb-3 text-sm">
        <span className="text-slate-500">Cuotas del año</span>
        <button onClick={() => setAnio((a) => a - 1)} className="p-1 rounded-lg border border-slate-200 bg-white" aria-label="Año anterior">
          <ChevronLeft size={16} />
        </button>
        <span className="font-bold text-navy-900 w-12 text-center">{anio}</span>
        <button onClick={() => setAnio((a) => a + 1)} className="p-1 rounded-lg border border-slate-200 bg-white" aria-label="Año siguiente">
          <ChevronRight size={16} />
        </button>
      </div>

      <div className="relative mb-4">
        <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
        <input
          className={inputCls + ' pl-9'}
          placeholder="Buscar por nombre o DNI"
          value={busqueda}
          onChange={(e) => setBusqueda(e.target.value)}
        />
      </div>

      {error && <div className="mb-4 p-3 rounded-lg bg-red-50 text-red-700 text-sm">{error}</div>}

      {carnet && <CarnetModal soloVer datos={carnet} onCerrar={() => setCarnet(null)} />}

      {fotoGrande && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4" onClick={() => setFotoGrande(null)}>
          <img src={fotoGrande} alt="Foto del jugador" className="max-h-[85vh] max-w-full rounded-xl" />
        </div>
      )}

      {cargando ? (
        <p className="text-gray-500 text-sm">Cargando…</p>
      ) : filtro === 'mundialito' ? (
        <div className="bg-white rounded-xl border border-gray-100 shadow-sm overflow-hidden">
          <div className="px-4 pt-4 pb-3 text-center">
            <p className="font-display text-lg sm:text-xl font-extrabold uppercase tracking-wide text-navy-900 leading-tight">
              Mundialito {new Date().getMonth() === 11 ? new Date().getFullYear() + 1 : new Date().getFullYear()} · Lista de buena fe
            </p>
            <div className="flex flex-wrap justify-center sm:justify-between gap-x-4 gap-y-1 text-sm text-slate-600 mt-2">
              <span>Escuela / club: <b>{session.nombre}</b></span>
              <span>Jugadores: <b>{visibles.length}</b></span>
            </div>
          </div>
          {visibles.length === 0 ? (
            <p className="text-gray-500 text-sm p-6 text-center">
              Todavía no hay jugadores en la lista del Mundialito. Se agregan con el botón “Mundialito” de cada jugador, en la vista “Todos”.
            </p>
          ) : (
            <>
            {/* Celular: una fila por jugador, sin tabla ancha */}
            <ol className="sm:hidden divide-y divide-slate-100 border-t border-slate-100">
              {[...visibles].sort((a, b) => a.fecha_nacimiento.localeCompare(b.fecha_nacimiento) || a.apellido.localeCompare(b.apellido)).map((j, i) => (
                <li key={j.id} className="flex gap-3 px-4 py-3">
                  <span className="w-6 shrink-0 text-right font-bold text-slate-400">{i + 1}</span>
                  <div className="min-w-0">
                    <p className="font-semibold text-slate-900 break-words">{j.apellido.toUpperCase()}, {j.nombre}</p>
                    <p className="text-[13px] text-slate-600 mt-0.5">
                      DNI {j.dni ? j.dni.replace(/\B(?=(\d{3})+(?!\d))/g, '.') : '—'} · {j.fecha_nacimiento ? formatoFecha(j.fecha_nacimiento) : '—'}
                    </p>
                    <span className="inline-block mt-1 text-[11px] font-bold rounded-full bg-navy-900 text-white px-2 py-0.5">Cat. {j.fecha_nacimiento.slice(0, 4) || '—'}</span>
                  </div>
                </li>
              ))}
            </ol>
            <div className="hidden sm:block overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="bg-navy-900 text-white text-xs uppercase tracking-wide">
                    <th className="px-3 py-2 text-left w-10">N°</th>
                    <th className="px-3 py-2 text-left">Apellido y nombre</th>
                    <th className="px-3 py-2 text-left whitespace-nowrap">D.N.I.</th>
                    <th className="px-3 py-2 text-left whitespace-nowrap">Fecha nac.</th>
                    <th className="px-3 py-2 text-left">Cat.</th>
                  </tr>
                </thead>
                <tbody>
                  {[...visibles]
                    .sort((a, b) => a.fecha_nacimiento.localeCompare(b.fecha_nacimiento) || a.apellido.localeCompare(b.apellido))
                    .map((j, i) => (
                      <tr key={j.id} className={i % 2 ? 'bg-slate-50' : 'bg-white'}>
                        <td className="px-3 py-2 text-slate-500">{i + 1}</td>
                        <td className="px-3 py-2 font-medium text-slate-900">{j.apellido.toUpperCase()}, {j.nombre}</td>
                        <td className="px-3 py-2 whitespace-nowrap">{j.dni ? j.dni.replace(/\B(?=(\d{3})+(?!\d))/g, '.') : '—'}</td>
                        <td className="px-3 py-2 whitespace-nowrap">{j.fecha_nacimiento ? formatoFecha(j.fecha_nacimiento) : '—'}</td>
                        <td className="px-3 py-2">{j.fecha_nacimiento.slice(0, 4) || '—'}</td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
            </>
          )}
        </div>
      ) : visibles.length === 0 ? (
        <p className="text-gray-500 text-sm bg-white rounded-xl p-6 text-center">
          {jugadores.length === 0
            ? 'Todavía no hay inscriptos. Compartí con los padres el link tuligalp.com/inscripcion (botón “Inscribir jugador”).'
            : 'No hay jugadores en esta vista.'}
        </p>
      ) : (
        <div className="space-y-3">
          {visibles.map((j) => (
            <div key={j.id} data-reveal className="bg-white rounded-xl border border-gray-100 shadow-sm p-4">
              <div className="flex flex-wrap items-start gap-3">
                <button
                  type="button"
                  onClick={() => fotos[String(j.id)] && setFotoGrande(fotos[String(j.id)])}
                  className="w-14 h-14 rounded-xl bg-gray-100 overflow-hidden flex items-center justify-center shrink-0"
                >
                  {fotos[String(j.id)] ? (
                    <img src={fotos[String(j.id)]} alt={`Foto de ${j.nombre}`} className="w-full h-full object-cover" />
                  ) : (
                    <User className="text-gray-400" />
                  )}
                </button>
                <div className="min-w-0 flex-1 basis-48">
                  <p className="font-semibold">
                    {j.apellido}, {j.nombre}
                    {j.visto_escuela === false && (
                      <span className="ml-2 align-middle text-[10px] font-extrabold uppercase tracking-wide bg-amber-400 text-amber-950 rounded-full px-2 py-0.5">Nuevo</span>
                    )}
                  </p>
                  <p className="text-sm text-gray-500">
                    {j.dni ? <>DNI {j.dni} · {formatoFecha(j.fecha_nacimiento)} · Categoría {j.fecha_nacimiento.slice(0, 4)}</> : 'DNI y fecha: los carga el administrador mirando el carnet'}
                  </p>
                  {j.revision_admin ? (
                    <p className="inline-flex items-center gap-1 text-[11px] font-bold text-amber-800 bg-amber-100 border border-amber-300 rounded-full px-2 py-0.5 my-0.5">
                      <AlertTriangle size={12} /> En revisión del administrador
                    </p>
                  ) : j.verificado ? (
                    <p className="inline-flex items-center gap-1 text-[11px] font-bold text-green-700 bg-green-50 border border-green-200 rounded-full px-2 py-0.5 my-0.5">
                      <ShieldCheck size={12} /> {j.origen_datos === 'carnet' ? 'Datos del carnet anterior' : 'Verificado con DNI'}
                    </p>
                  ) : (
                    <p className="inline-flex items-center gap-1 text-[11px] font-bold text-amber-700 bg-amber-50 border border-amber-200 rounded-full px-2 py-0.5 my-0.5">
                      <AlertTriangle size={12} /> {j.origen_datos === 'carnet' ? 'Leído del carnet · revisar fecha y DNI' : 'Cargado a mano · revisar'}
                    </p>
                  )}
                  {j.fecha_carnet && j.fecha_carnet !== j.fecha_nacimiento && (
                    <p className="flex items-start gap-1 text-xs font-semibold text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-2 py-1 my-0.5">
                      <AlertTriangle size={13} className="flex-shrink-0 mt-px" />
                      <span>La fecha del carnet anterior ({formatoFecha(j.fecha_carnet)}) no coincide con el DNI ({formatoFecha(j.fecha_nacimiento)}). Vale la del DNI.</span>
                    </p>
                  )}
                  <p className="text-sm text-gray-500 flex items-center gap-1">
                    <Phone size={13} /> {j.tutor_nombre} ·{' '}
                    <a
                      className="text-navy-800 font-medium hover:underline"
                      href={`https://wa.me/${j.tutor_telefono.replace(/\D/g, '')}`}
                      target="_blank"
                      rel="noreferrer"
                    >
                      {j.tutor_telefono}
                    </a>
                  </p>
                  {tieneAlertaMedica(j.ficha_medica) && (
                    <p className="mt-1 inline-flex items-start gap-1 text-xs font-semibold text-red-700 bg-red-50 border border-red-200 rounded-lg px-2 py-1">
                      <AlertTriangle size={13} className="flex-shrink-0 mt-px" />
                      <span>
                        {[...antecedentesPositivos(j.ficha_medica), j.ficha_medica?.medicacion?.trim() && !/^no\b|^ninguna/i.test(j.ficha_medica.medicacion.trim()) ? `Medicación: ${j.ficha_medica.medicacion.trim()}` : '']
                          .filter(Boolean)
                          .join(' · ')}
                      </span>
                    </p>
                  )}
                </div>
                <div className="ml-auto flex flex-wrap items-center gap-2 w-full sm:w-auto">
                  <button
                    type="button"
                    onClick={() =>
                      setCarnet({
                        escuela: session.nombre,
                        apellido: j.apellido,
                        nombre: j.nombre,
                        fechaNacimiento: j.fecha_nacimiento,
                        dni: j.dni,
                        foto: fotos[String(j.id)] ?? null,
                        pendiente: j.estado !== 'aprobado',
                      })
                    }
                    className="flex items-center gap-1 px-2.5 py-1 rounded-lg border text-xs font-medium text-navy-800 border-slate-200"
                  >
                    <CreditCard size={14} /> Carnet
                  </button>
                  {j.tiene_documento && (
                    <button
                      type="button"
                      onClick={async () => {
                        const ventana = window.open('', '_blank');
                        try {
                          const url = await urlDocumento(j.id);
                          if (ventana) ventana.location.href = url;
                          else window.location.href = url;
                        } catch (e) {
                          ventana?.close();
                          alert(e instanceof Error ? e.message : 'No se pudo abrir el documento.');
                        }
                      }}
                      className="flex items-center gap-1 px-2.5 py-1 rounded-lg border text-xs font-medium text-navy-800 border-slate-200"
                    >
                      <FileImage size={14} /> Documento
                    </button>
                  )}
                  {j.ficha_medica && (
                    <button
                      type="button"
                      onClick={() =>
                        descargarFichaPdf({
                          escuela: session.nombre,
                          nombre: j.nombre,
                          apellido: j.apellido,
                          dni: j.dni,
                          fechaNacimiento: j.fecha_nacimiento,
                          tutorTelefono: j.tutor_telefono,
                          ficha: j.ficha_medica!,
                        })
                      }
                      className="flex items-center gap-1 px-2.5 py-1 rounded-lg border text-xs font-medium text-navy-800 border-slate-200"
                    >
                      <HeartPulse size={14} /> Ficha
                    </button>
                  )}
                  {session.admin && (
                    <button
                      onClick={() => {
                        setErrorCorr('');
                        setCorrigiendo({ id: j.id, nombre: j.nombre, apellido: j.apellido, dni: j.dni, fecha: j.fecha_nacimiento });
                      }}
                      className="flex items-center gap-1 px-2.5 py-1 rounded-lg border text-xs font-medium text-amber-800 border-amber-300 bg-amber-50"
                    >
                      <Pencil size={13} /> DNI / fecha
                    </button>
                  )}
                  <span className={cn('px-2 py-0.5 rounded-full text-xs font-medium capitalize', badge[j.estado])}>
                    {j.estado}
                  </span>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 mt-3">
                <Toggle label="Carnet" valor={j.carnet} disabled={ocupado === j.id} onChange={() => cambiar(j, { carnet: !j.carnet })} />
                <Toggle
                  label="Seguro pago"
                  valor={j.seguro_pago}
                  disabled={ocupado === j.id}
                  onChange={() => cambiar(j, { seguro: !j.seguro_pago })}
                />
                <Toggle
                  label="Mundialito"
                  valor={j.mundialito}
                  disabled={ocupado === j.id}
                  onChange={() => cambiar(j, { mundialito: !j.mundialito })}
                />
                <div className="ml-auto flex gap-2">
                  {j.estado !== 'aprobado' && !j.revision_admin && (
                    <button
                      disabled={ocupado === j.id}
                      onClick={() => cambiar(j, { estado: 'aprobado' })}
                      className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-green-600 text-white text-sm disabled:opacity-50"
                    >
                      <Check size={15} /> Aprobar
                    </button>
                  )}
                  {j.estado === 'rechazado' && (
                    <button
                      disabled={ocupado === j.id}
                      onClick={() => eliminar(j)}
                      className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-red-600 text-white text-sm disabled:opacity-50"
                    >
                      <Trash2 size={15} /> Eliminar
                    </button>
                  )}
                  {j.revision_admin && (
                    <span className="text-xs text-amber-800 self-center">Lo aprueba o rechaza el administrador</span>
                  )}
                  {j.estado !== 'rechazado' && !j.revision_admin && (
                    <button
                      disabled={ocupado === j.id}
                      onClick={() => cambiar(j, { estado: 'rechazado' })}
                      className="flex items-center gap-1 px-3 py-1.5 rounded-lg border border-red-300 text-red-700 text-sm disabled:opacity-50"
                    >
                      <X size={15} /> Rechazar
                    </button>
                  )}
                </div>
              </div>
              <div className="mt-3 border-t border-slate-100 pt-2">
                <button
                  type="button"
                  onClick={() => setAbiertas((x) => { const n = new Set(x); if (n.has(j.id)) n.delete(j.id); else n.add(j.id); return n; })}
                  className="w-full flex items-center gap-2 text-sm text-slate-700 py-1"
                >
                  <ChevronDown size={16} className={cn('transition-transform', abiertas.has(j.id) ? 'rotate-180' : '')} />
                  <span className="font-semibold">Cuotas {anio}</span>
                  <span className={cn('ml-1 text-xs font-bold px-2 py-0.5 rounded-full', (cuotas[j.id]?.length || 0) === 12 ? 'bg-green-100 text-green-700' : 'bg-slate-100 text-slate-600')}>
                    {cuotas[j.id]?.length || 0}/12 pagas
                  </span>
                </button>
                {abiertas.has(j.id) && (
                  <div className="grid grid-cols-4 sm:grid-cols-6 gap-1.5 mt-2 anim-fade-in">
                    {MESES.map((m, i) => {
                      const paga = (cuotas[j.id] || []).includes(i + 1);
                      return (
                        <button
                          key={m}
                          type="button"
                          disabled={marcando === `${j.id}-${i + 1}`}
                          onClick={() => setConfirmarCuota({ j, mes: i + 1 })}
                          className={cn(
                            'rounded-lg border py-1.5 text-xs font-bold transition-colors disabled:opacity-60',
                            paga ? 'bg-green-500 border-green-500 text-white' : 'bg-white border-slate-200 text-slate-500 hover:border-slate-300'
                          )}
                        >
                          {m}
                          <span className="block text-[10px] font-semibold">{paga ? 'PAGADA' : 'NO PAGADA'}</span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
      </div>
    </div>
  );
};

const EscuelaPage: React.FC = () => {
  const [session, setSession] = useState<EscuelaSession | null>(getEscuelaSession());
  const navigate = useNavigate();

  const salir = async () => {
    const eraAdmin = !!session?.admin;
    await escuelaLogout();
    setSession(null);
    if (eraAdmin) navigate('/admin/escuelas');
  };

  return session ? <PanelEscuela session={session} onSalir={salir} /> : <LoginEscuela onLogin={setSession} />;
};

export default EscuelaPage;
