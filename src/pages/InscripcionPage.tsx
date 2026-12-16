import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, ClipboardList } from 'lucide-react';
import { EscuelaPublica, escuelasPublicas, inscribirJugador } from '../services/escuelasService';

const inputCls =
  'w-full border border-gray-300 rounded-lg px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500';

const vacio = {
  escuelaId: '',
  nombre: '',
  apellido: '',
  dni: '',
  fechaNacimiento: '',
  tutorNombre: '',
  tutorTelefono: '',
  tutorEmail: '',
};

const InscripcionPage: React.FC = () => {
  const [escuelas, setEscuelas] = useState<EscuelaPublica[]>([]);
  const [form, setForm] = useState(vacio);
  const [acepta, setAcepta] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState('');
  const [listo, setListo] = useState<{ jugador: string; escuela: string } | null>(null);

  useEffect(() => {
    escuelasPublicas()
      .then(setEscuelas)
      .catch(() => setError('No pudimos cargar las escuelas. Probá de nuevo en unos minutos.'));
  }, []);

  const set = (campo: keyof typeof vacio) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    setForm({ ...form, [campo]: e.target.value });

  const anio = form.fechaNacimiento ? form.fechaNacimiento.slice(0, 4) : '';

  const enviar = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setEnviando(true);
    try {
      await inscribirJugador({ ...form, escuelaId: Number(form.escuelaId) });
      const escuela = escuelas.find((x) => x.id === Number(form.escuelaId))?.nombre ?? '';
      setListo({ jugador: `${form.nombre} ${form.apellido}`, escuela });
      setForm({ ...vacio, escuelaId: form.escuelaId, tutorNombre: form.tutorNombre, tutorTelefono: form.tutorTelefono, tutorEmail: form.tutorEmail });
      setAcepta(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Ocurrió un error.');
    } finally {
      setEnviando(false);
    }
  };

  return (
    <div className="container mx-auto px-4 py-8 max-w-2xl">
      <div className="mb-6">
        <h1 className="text-2xl md:text-3xl font-bold flex items-center gap-2">
          <ClipboardList className="text-primary-600" /> Lista de buena fe
        </h1>
        <p className="text-gray-600 mt-2">
          Inscribí a tu hijo o hija en su escuela. La escuela revisa la inscripción y la aprueba cuando estén al día los pagos.
        </p>
      </div>

      {listo && (
        <div className="mb-6 p-4 rounded-xl bg-green-50 border border-green-200 text-green-800 flex gap-3">
          <CheckCircle2 className="shrink-0 mt-0.5" />
          <div>
            <p className="font-semibold">¡Inscripción enviada!</p>
            <p className="text-sm">
              {listo.jugador} quedó inscripto en {listo.escuela} y está <b>pendiente de aprobación</b>. Si tenés otro hijo,
              podés cargarlo abajo (dejamos tus datos completos).
            </p>
          </div>
        </div>
      )}

      <form onSubmit={enviar} className="bg-white rounded-2xl shadow-sm border border-gray-100 p-5 md:p-6 space-y-5">
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Escuela *</label>
          <select className={inputCls} value={form.escuelaId} onChange={set('escuelaId')} required>
            <option value="">Elegí la escuela</option>
            {escuelas.map((e) => (
              <option key={e.id} value={e.id}>
                {e.nombre}
              </option>
            ))}
          </select>
        </div>

        <fieldset className="space-y-3">
          <legend className="text-sm font-semibold text-gray-800 mb-1">Datos del jugador</legend>
          <div className="grid gap-3 sm:grid-cols-2">
            <input className={inputCls} placeholder="Nombre *" value={form.nombre} onChange={set('nombre')} required />
            <input className={inputCls} placeholder="Apellido *" value={form.apellido} onChange={set('apellido')} required />
            <input
              className={inputCls}
              placeholder="DNI (solo números) *"
              inputMode="numeric"
              value={form.dni}
              onChange={set('dni')}
              required
            />
            <div>
              <input
                type="date"
                className={inputCls}
                value={form.fechaNacimiento}
                onChange={set('fechaNacimiento')}
                required
                aria-label="Fecha de nacimiento"
              />
              <p className="text-xs text-gray-500 mt-1">
                Fecha de nacimiento{anio && <> · Categoría <b>{anio}</b></>}
              </p>
            </div>
          </div>
        </fieldset>

        <fieldset className="space-y-3">
          <legend className="text-sm font-semibold text-gray-800 mb-1">Datos del padre, madre o tutor</legend>
          <div className="grid gap-3 sm:grid-cols-2">
            <input
              className={inputCls}
              placeholder="Nombre y apellido *"
              value={form.tutorNombre}
              onChange={set('tutorNombre')}
              required
            />
            <input
              className={inputCls}
              placeholder="Teléfono / WhatsApp *"
              inputMode="tel"
              value={form.tutorTelefono}
              onChange={set('tutorTelefono')}
              required
            />
            <input
              className={inputCls + ' sm:col-span-2'}
              type="email"
              placeholder="Email (opcional)"
              value={form.tutorEmail}
              onChange={set('tutorEmail')}
            />
          </div>
        </fieldset>

        <label className="flex items-start gap-2 text-sm text-gray-700">
          <input type="checkbox" className="mt-1" checked={acepta} onChange={(e) => setAcepta(e.target.checked)} required />
          <span>
            Soy el padre, madre o tutor y autorizo a la escuela y a la liga a usar estos datos solo para la inscripción y la
            lista de buena fe.
          </span>
        </label>

        {error && <div className="p-3 rounded-lg bg-red-50 text-red-700 text-sm">{error}</div>}

        <button
          disabled={enviando || !acepta}
          className="w-full bg-primary-600 hover:bg-primary-700 text-white font-semibold py-3 rounded-xl disabled:opacity-50"
        >
          {enviando ? 'Enviando…' : 'Enviar inscripción'}
        </button>
      </form>

      <p className="text-center text-sm text-gray-500 mt-6">
        ¿Sos de una escuela?{' '}
        <Link to="/escuela" className="text-primary-700 font-medium hover:underline">
          Ingresá acá
        </Link>
      </p>
    </div>
  );
};

export default InscripcionPage;
