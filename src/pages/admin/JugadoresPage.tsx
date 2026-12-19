import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertTriangle, Pencil, Save, Search, X } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { EscuelasError, JugadorAdmin, adminBuscarJugadores, adminCorregirJugador } from '../../services/escuelasService';

const inputCls = 'w-full border border-gray-300 rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500';
const fmt = (f: string) => f.split('-').reverse().join('/');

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

  const manejarError = (e: unknown) => {
    if (e instanceof EscuelasError && e.code === 'SESION_INVALIDA') {
      logout();
      navigate('/admin/login');
      return;
    }
    setError(e instanceof Error ? e.message : 'Ocurrió un error.');
  };

  const buscar = async (texto = q) => {
    setCargando(true);
    setError('');
    try {
      setLista(await adminBuscarJugadores(texto));
    } catch (e) {
      manejarError(e);
    } finally {
      setCargando(false);
    }
  };

  useEffect(() => {
    buscar('');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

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
              <div key={j.id} className="bg-white border border-gray-200 rounded-xl p-4 flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-semibold text-gray-900">{j.apellido}, {j.nombre}</p>
                  <p className="text-sm text-gray-500">
                    {j.escuela} · DNI {j.dni} · {fmt(j.fecha_nacimiento)} · {j.origen_datos === 'carnet' ? 'del carnet' : 'del DNI'}
                  </p>
                  {j.fecha_carnet && j.fecha_carnet !== j.fecha_nacimiento && (
                    <p className="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-amber-800 bg-amber-50 border border-amber-200 rounded-md px-2 py-0.5">
                      <AlertTriangle size={12} /> El carnet anterior dice {fmt(j.fecha_carnet)}
                    </p>
                  )}
                </div>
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
            )
          )}
        </div>
      )}
    </div>
  );
};

export default JugadoresPage;
