import React, { useEffect, useState } from 'react';
import { Plus, KeyRound, Power, Pencil, Save, School, UserPlus, Users } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';
import {
  LIGAS_ESCUELAS,
  EscuelaAdmin,
  EscuelasError,
  actualizarEscuela,
  adminEntrarEscuela,
  asignarUsuario,
  crearEscuela,
  getAdminToken,
  listarEscuelas,
} from '../../services/escuelasService';

const inputCls =
  'w-full border border-gray-300 rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500';

const EscuelasPage: React.FC = () => {
  const { logout } = useAuth();
  const navigate = useNavigate();
  const [escuelas, setEscuelas] = useState<EscuelaAdmin[]>([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState('');
  const [aviso, setAviso] = useState('');
  const [creando, setCreando] = useState(false);
  const [form, setForm] = useState({ nombre: '', usuario: '', password: '', ligaId: 1 });
  const [ligaFiltro, setLigaFiltro] = useState<number>(1);
  const [editando, setEditando] = useState<{ id: number; nombre: string } | null>(null);
  const [cambiandoPass, setCambiandoPass] = useState<{ id: number; password: string } | null>(null);
  const [asignando, setAsignando] = useState<{ id: number; usuario: string; password: string } | null>(null);
  const [buscar, setBuscar] = useState('');
  const [guardando, setGuardando] = useState(false);

  const sinToken = !getAdminToken();

  const manejarError = (e: unknown) => {
    if (e instanceof EscuelasError && e.code === 'SESION_INVALIDA') {
      logout();
      navigate('/admin/login');
      return;
    }
    setError(e instanceof Error ? e.message : 'Ocurrió un error.');
  };

  const cargar = async () => {
    setCargando(true);
    setError('');
    try {
      setEscuelas(await listarEscuelas());
    } catch (e) {
      manejarError(e);
    } finally {
      setCargando(false);
    }
  };

  useEffect(() => {
    if (!sinToken) cargar();
    else setCargando(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const ejecutar = async (accion: () => Promise<void>, mensaje: string) => {
    setGuardando(true);
    setError('');
    setAviso('');
    try {
      await accion();
      setAviso(mensaje);
      await cargar();
    } catch (e) {
      manejarError(e);
    } finally {
      setGuardando(false);
    }
  };

  const handleCrear = (e: React.FormEvent) => {
    e.preventDefault();
    ejecutar(async () => {
      await crearEscuela(form.nombre, form.usuario, form.password, form.ligaId);
      setForm({ nombre: '', usuario: '', password: '', ligaId: form.ligaId });
      setCreando(false);
    }, `Escuela creada. Usuario: ${form.usuario.trim().toLowerCase()}`);
  };

  if (sinToken) {
    return (
      <div className="bg-white rounded-md shadow-sm p-6">
        <h2 className="text-xl font-semibold mb-2">Escuelas</h2>
        <p className="text-gray-600 mb-4">
          Para administrar escuelas tenés que volver a iniciar sesión (actualizamos la seguridad del panel).
        </p>
        <button
          onClick={() => {
            logout();
            navigate('/admin/login');
          }}
          className="bg-primary-600 text-white px-4 py-2 rounded-md text-sm"
        >
          Iniciar sesión de nuevo
        </button>
      </div>
    );
  }

  return (
    <div className="bg-white rounded-md shadow-sm p-6">
      <div className="flex flex-wrap items-center gap-3 mb-6">
        <div>
          <h2 className="text-xl font-semibold flex items-center gap-2">
            <School size={22} /> Escuelas
          </h2>
          <p className="text-sm text-gray-500">
            Asigná usuario y contraseña a cada escuela. Con eso entra en <span className="font-medium">tuligalp.com/escuela</span> y aprueba a sus jugadores.
          </p>
        </div>
        <button
          onClick={() => { setForm((f) => ({ ...f, ligaId: ligaFiltro })); setCreando(true); }}
          className="ml-auto flex items-center gap-2 bg-primary-600 text-white px-4 py-2 rounded-md text-sm hover:bg-primary-700"
        >
          <Plus size={16} /> Nueva escuela
        </button>
      </div>

      {error && <div className="mb-4 p-3 rounded-md bg-red-50 text-red-700 text-sm">{error}</div>}
      {aviso && <div className="mb-4 p-3 rounded-md bg-green-50 text-green-700 text-sm">{aviso}</div>}

      {creando && (
        <form onSubmit={handleCrear} className="mb-6 p-4 border border-gray-200 rounded-md bg-gray-50 grid gap-3 sm:grid-cols-3">
          <div className="sm:col-span-3">
            <label className="block text-xs font-medium text-gray-600 mb-1">Liga</label>
            <select className={inputCls} value={form.ligaId} onChange={(e) => setForm({ ...form, ligaId: Number(e.target.value) })}>
              {LIGAS_ESCUELAS.map((l) => (
                <option key={l.id} value={l.id}>{l.nombre}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-600 mb-1">Nombre de la escuela</label>
            <input
              className={inputCls}
              value={form.nombre}
              onChange={(e) => setForm({ ...form, nombre: e.target.value })}
              placeholder="Ej: Cerrito F.C"
              required
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-600 mb-1">Usuario</label>
            <input
              className={inputCls}
              value={form.usuario}
              onChange={(e) => setForm({ ...form, usuario: e.target.value.replace(/\s/g, '') })}
              placeholder="Ej: cerrito"
              autoCapitalize="none"
              required
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-600 mb-1">Contraseña (mín. 6)</label>
            <input
              className={inputCls}
              value={form.password}
              onChange={(e) => setForm({ ...form, password: e.target.value })}
              minLength={6}
              required
            />
          </div>
          <div className="sm:col-span-3 flex gap-2 justify-end">
            <button type="button" onClick={() => setCreando(false)} className="px-4 py-2 text-sm rounded-md border">
              Cancelar
            </button>
            <button disabled={guardando} className="px-4 py-2 text-sm rounded-md bg-primary-600 text-white disabled:opacity-50">
              {guardando ? 'Creando…' : 'Crear escuela'}
            </button>
          </div>
        </form>
      )}

      <div className="flex gap-2 mb-3">
        {LIGAS_ESCUELAS.map((l) => (
          <button
            key={l.id}
            type="button"
            onClick={() => setLigaFiltro(l.id)}
            className={
              'rounded-lg border py-2 px-4 text-sm font-semibold ' +
              (ligaFiltro === l.id ? 'bg-navy-900 text-white border-navy-900' : 'bg-white text-gray-700 border-gray-300 hover:bg-gray-50')
            }
          >
            {l.nombre} ({escuelas.filter((e) => (e.liga_id ?? 1) === l.id).length})
          </button>
        ))}
      </div>

      {escuelas.length > 0 && (
        <input
          className={inputCls + ' mb-4 max-w-sm'}
          placeholder="Buscar escuela"
          value={buscar}
          onChange={(e) => setBuscar(e.target.value)}
        />
      )}

      {cargando ? (
        <p className="text-gray-500 text-sm">Cargando…</p>
      ) : escuelas.length === 0 ? (
        <p className="text-gray-500 text-sm">Todavía no hay escuelas. Creá la primera con “Nueva escuela”.</p>
      ) : (
        <>
          {/* Editores (nombre, contraseña, usuario) en una ventana: se usan cómodos también desde el celular */}
          {(editando || cambiandoPass || asignando) && (
            <div className="fixed inset-0 z-[60] bg-black/50 flex items-end sm:items-center justify-center p-3" onClick={() => { setEditando(null); setCambiandoPass(null); setAsignando(null); }}>
              <div className="w-full max-w-md bg-white rounded-2xl p-5 space-y-3" onClick={(e) => e.stopPropagation()}>
                {(() => {
                  const id = editando?.id ?? cambiandoPass?.id ?? asignando?.id;
                  const esc = escuelas.find((x) => x.id === id);
                  if (!esc) return null;
                  const cerrar = () => { setEditando(null); setCambiandoPass(null); setAsignando(null); };
                  if (editando) {
                    return (
                      <>
                        <h3 className="font-bold text-gray-900 text-lg">Editar nombre</h3>
                        <input className={inputCls} value={editando.nombre} autoFocus onChange={(e) => setEditando({ ...editando, nombre: e.target.value })} />
                        <div className="flex gap-2 justify-end">
                          <button onClick={cerrar} className="px-4 py-2 rounded-lg border border-gray-300 text-sm">Cancelar</button>
                          <button
                            disabled={!editando.nombre.trim()}
                            onClick={() => ejecutar(async () => { await actualizarEscuela(esc.id, { nombre: editando.nombre }); setEditando(null); }, 'Nombre actualizado.')}
                            className="inline-flex items-center gap-1 px-4 py-2 rounded-lg bg-green-600 text-white text-sm font-semibold disabled:opacity-40"
                          >
                            <Save size={16} /> Guardar
                          </button>
                        </div>
                      </>
                    );
                  }
                  if (cambiandoPass) {
                    return (
                      <>
                        <h3 className="font-bold text-gray-900 text-lg">Cambiar contraseña</h3>
                        <p className="text-sm text-gray-500">{esc.nombre} · usuario <b className="font-mono">{esc.usuario}</b></p>
                        <input className={inputCls} placeholder="Nueva contraseña (mínimo 6)" autoFocus autoCapitalize="none" autoComplete="new-password" value={cambiandoPass.password} onChange={(e) => setCambiandoPass({ ...cambiandoPass, password: e.target.value })} />
                        <div className="flex gap-2 justify-end">
                          <button onClick={cerrar} className="px-4 py-2 rounded-lg border border-gray-300 text-sm">Cancelar</button>
                          <button
                            disabled={cambiandoPass.password.length < 6}
                            onClick={() => ejecutar(async () => { await actualizarEscuela(esc.id, { password: cambiandoPass.password }); setCambiandoPass(null); }, `Contraseña de ${esc.nombre} actualizada.`)}
                            className="inline-flex items-center gap-1 px-4 py-2 rounded-lg bg-green-600 text-white text-sm font-semibold disabled:opacity-40"
                          >
                            <Save size={16} /> Guardar
                          </button>
                        </div>
                      </>
                    );
                  }
                  return (
                    <>
                      <h3 className="font-bold text-gray-900 text-lg">Asignar usuario</h3>
                      <p className="text-sm text-gray-500">{esc.nombre}</p>
                      <input className={inputCls} placeholder="Usuario" autoFocus autoCapitalize="none" autoComplete="off" value={asignando!.usuario} onChange={(e) => setAsignando({ ...asignando!, usuario: e.target.value.replace(/\s/g, '') })} />
                      <input className={inputCls} placeholder="Contraseña (mínimo 6)" autoCapitalize="none" autoComplete="new-password" value={asignando!.password} onChange={(e) => setAsignando({ ...asignando!, password: e.target.value })} />
                      <div className="flex gap-2 justify-end">
                        <button onClick={cerrar} className="px-4 py-2 rounded-lg border border-gray-300 text-sm">Cancelar</button>
                        <button
                          disabled={!asignando!.usuario || asignando!.password.length < 6}
                          onClick={() => ejecutar(async () => { await asignarUsuario(esc.id, asignando!.usuario, asignando!.password); setAsignando(null); }, `Usuario asignado a ${esc.nombre}: ${asignando!.usuario.toLowerCase()}`)}
                          className="inline-flex items-center gap-1 px-4 py-2 rounded-lg bg-green-600 text-white text-sm font-semibold disabled:opacity-40"
                        >
                          <Save size={16} /> Guardar
                        </button>
                      </div>
                    </>
                  );
                })()}
              </div>
            </div>
          )}

          <div className="divide-y divide-gray-100 border-t border-gray-100">
            {escuelas
              .filter((esc) => (esc.liga_id ?? 1) === ligaFiltro && esc.nombre.toLowerCase().includes(buscar.trim().toLowerCase()))
              .map((esc) => (
                <div key={esc.id} className="py-3 flex flex-col md:flex-row md:items-center gap-2 md:gap-4">
                  <div className="min-w-0 md:w-56">
                    <p className="font-semibold text-gray-900">{esc.nombre}</p>
                    <p className="text-xs mt-0.5">
                      {esc.usuario ? <span className="font-mono text-gray-700">{esc.usuario}</span> : <span className="text-gray-400">Sin usuario</span>}
                      <span className={'ml-2 px-2 py-0.5 rounded-full ' + (esc.activo ? 'bg-green-100 text-green-700' : 'bg-gray-200 text-gray-600')}>
                        {esc.activo ? 'Activa' : 'Desactivada'}
                      </span>
                    </p>
                  </div>
                  <p className="text-xs text-gray-500 md:flex-1">
                    {esc.total} inscriptos · {esc.pendientes} pendientes · {esc.aprobados} aprobados
                  </p>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      title="Ver y editar los jugadores de esta escuela"
                      disabled={!esc.activo}
                      onClick={async () => {
                        try {
                          await adminEntrarEscuela(esc.id);
                          navigate('/escuela');
                        } catch (e) {
                          manejarError(e);
                        }
                      }}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-md border border-primary-200 text-primary-700 text-xs font-medium hover:bg-primary-50 disabled:opacity-40"
                    >
                      <Users size={14} /> Jugadores
                    </button>
                    {esc.usuario ? (
                      <button
                        onClick={() => setCambiandoPass({ id: esc.id, password: '' })}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-md border border-gray-300 text-gray-700 text-xs font-medium hover:bg-gray-50"
                      >
                        <KeyRound size={14} /> Contraseña
                      </button>
                    ) : (
                      <button
                        onClick={() => setAsignando({ id: esc.id, usuario: '', password: '' })}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-md bg-primary-600 text-white text-xs font-medium"
                      >
                        <UserPlus size={14} /> Asignar usuario
                      </button>
                    )}
                    <button
                      title="Editar nombre"
                      onClick={() => setEditando({ id: esc.id, nombre: esc.nombre })}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-md border border-gray-300 text-gray-700 text-xs font-medium hover:bg-gray-50"
                    >
                      <Pencil size={14} /> Nombre
                    </button>
                    <button
                      title={esc.activo ? 'Desactivar' : 'Activar'}
                      onClick={() =>
                        ejecutar(
                          () => actualizarEscuela(esc.id, { activo: !esc.activo }),
                          esc.activo ? `${esc.nombre} desactivada.` : `${esc.nombre} activada.`
                        )
                      }
                      className={'p-1.5 rounded-md ' + (esc.activo ? 'text-red-600 hover:bg-red-50' : 'text-green-700 hover:bg-green-50')}
                    >
                      <Power size={16} />
                    </button>
                  </div>
                </div>
              ))}
          </div>
        </>
      )}
    </div>
  );
};

export default EscuelasPage;
