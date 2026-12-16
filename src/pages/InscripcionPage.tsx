import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, ClipboardList, Camera, ScanLine, Loader2, CreditCard } from 'lucide-react';
import { leerDni, comprimirFoto } from '../utils/dni';
import CarnetModal from '../components/CarnetModal';
import { DatosCarnet } from '../utils/carnet';
import { EscuelaPublica, escuelasPublicas, inscribirJugador, subirFotoJugador } from '../services/escuelasService';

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
  const [listo, setListo] = useState<{ jugador: string; escuela: string; carnet: DatosCarnet } | null>(null);
  const [verCarnet, setVerCarnet] = useState(false);
  const [escaneando, setEscaneando] = useState(false);
  const [dniMsg, setDniMsg] = useState<{ ok: boolean; texto: string } | null>(null);
  const [foto, setFoto] = useState<File | null>(null);
  const [fotoPreview, setFotoPreview] = useState<string | null>(null);
  const escuelaRef = useRef<HTMLSelectElement>(null);

  const escanear = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const archivo = e.target.files?.[0];
    e.target.value = '';
    if (!archivo) return;
    setEscaneando(true);
    setDniMsg(null);
    try {
      const datos = await leerDni(archivo);
      if (datos) {
        setForm((f) => ({ ...f, ...datos }));
        setDniMsg({ ok: true, texto: 'Listo, cargamos los datos del DNI. Revisalos antes de enviar.' });
      } else {
        setDniMsg({
          ok: false,
          texto: 'No pudimos leer el DNI. Sacá la foto del frente con buena luz, que se vea nítido el código de barras, o completá los datos a mano.',
        });
      }
    } catch {
      setDniMsg({ ok: false, texto: 'No pudimos leer el DNI. Completá los datos a mano.' });
    } finally {
      setEscaneando(false);
    }
  };

  const elegirFoto = (e: React.ChangeEvent<HTMLInputElement>) => {
    const archivo = e.target.files?.[0];
    if (!archivo) return;
    setFoto(archivo);
    setFotoPreview((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return URL.createObjectURL(archivo);
    });
  };

  useEffect(() => {
    escuelasPublicas()
      .then(setEscuelas)
      .catch(() => setError('No pudimos cargar las escuelas. Probá de nuevo en unos minutos.'));
  }, []);

  const set = (campo: keyof typeof vacio) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    setForm((f) => ({ ...f, [campo]: e.target.value }));

  const anio = form.fechaNacimiento ? form.fechaNacimiento.slice(0, 4) : '';

  const enviar = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    // Validamos todo antes de subir nada (algunos celulares no respetan "required")
    const faltante = !form.escuelaId || !escuelas.some((x) => x.id === Number(form.escuelaId))
      ? 'Elegí la escuela del jugador.'
      : !form.nombre.trim() || !form.apellido.trim()
        ? 'Completá el nombre y apellido del jugador.'
        : !/^\d{7,9}$/.test(form.dni.replace(/\D/g, ''))
          ? 'Revisá el DNI del jugador (7 u 8 números).'
          : !form.fechaNacimiento
            ? 'Completá la fecha de nacimiento.'
            : !foto
              ? 'Falta la foto del jugador.'
              : !form.tutorNombre.trim() || !form.tutorTelefono.trim()
                ? 'Completá los datos del padre, madre o tutor.'
                : !acepta
                  ? 'Tenés que aceptar la autorización para continuar.'
                  : '';
    if (faltante) {
      setError(faltante);
      if (!form.escuelaId) escuelaRef.current?.focus();
      return;
    }
    setEnviando(true);
    try {
      if (!foto) throw new Error('Falta la foto del jugador.');
      const fotoPath = await subirFotoJugador(await comprimirFoto(foto));
      await inscribirJugador({ ...form, escuelaId: Number(form.escuelaId), fotoPath });
      const escuela = escuelas.find((x) => x.id === Number(form.escuelaId))?.nombre ?? '';
      setListo({
        jugador: `${form.nombre} ${form.apellido}`,
        escuela,
        carnet: {
          escuela,
          apellido: form.apellido.trim(),
          nombre: form.nombre.trim(),
          fechaNacimiento: form.fechaNacimiento,
          dni: form.dni.replace(/\D/g, ''),
          foto,
          pendiente: true,
        },
      });
      setForm({ ...vacio, escuelaId: form.escuelaId, tutorNombre: form.tutorNombre, tutorTelefono: form.tutorTelefono, tutorEmail: form.tutorEmail });
      setAcepta(false);
      setFoto(null);
      setFotoPreview(null);
      setDniMsg(null);
      window.scrollTo({ top: 0, behavior: 'smooth' });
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
            <button
              type="button"
              onClick={() => setVerCarnet(true)}
              className="mt-3 inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-green-600 text-white text-sm font-semibold"
            >
              <CreditCard size={18} /> Ver carnet
            </button>
          </div>
        </div>
      )}

      {verCarnet && listo && <CarnetModal datos={listo.carnet} onCerrar={() => setVerCarnet(false)} />}

      <form onSubmit={enviar} className="bg-white rounded-2xl shadow-sm border border-gray-100 p-5 md:p-6 space-y-5">
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Escuela *</label>
          <select
            ref={escuelaRef}
            className={`${inputCls} ${error && !form.escuelaId ? 'border-red-400 ring-2 ring-red-200' : ''}`}
            value={form.escuelaId}
            onChange={set('escuelaId')}
            required
          >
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
          <label
            className={
              'flex items-center justify-center gap-2 w-full border-2 border-dashed rounded-xl py-4 cursor-pointer font-medium ' +
              (escaneando ? 'border-gray-300 text-gray-400' : 'border-primary-400 text-primary-700 bg-primary-50')
            }
          >
            {escaneando ? <Loader2 className="animate-spin" size={20} /> : <ScanLine size={20} />}
            {escaneando ? 'Leyendo DNI…' : 'Sacale una foto al frente del DNI'}
            <input type="file" accept="image/*" className="hidden" onChange={escanear} disabled={escaneando} />
          </label>
          <p className="text-xs text-gray-500 -mt-1">Se completan solos el nombre, el DNI y la fecha de nacimiento.</p>
          {dniMsg && (
            <div className={'p-3 rounded-lg text-sm ' + (dniMsg.ok ? 'bg-green-50 text-green-700' : 'bg-yellow-50 text-yellow-800')}>
              {dniMsg.texto}
            </div>
          )}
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
          <div>
            <p className="text-sm font-medium text-gray-700 mb-1">Foto del jugador *</p>
            <label className="flex items-center gap-3 cursor-pointer">
              <div className="w-20 h-20 rounded-xl bg-gray-100 border border-gray-200 overflow-hidden flex items-center justify-center shrink-0">
                {fotoPreview ? (
                  <img src={fotoPreview} alt="Foto del jugador" className="w-full h-full object-cover" />
                ) : (
                  <Camera className="text-gray-400" />
                )}
              </div>
              <span className="text-sm text-primary-700 font-medium">{foto ? 'Cambiar foto' : 'Sacar o elegir una foto de la cara'}</span>
              <input type="file" accept="image/*" className="hidden" onChange={elegirFoto} />
            </label>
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
          disabled={enviando}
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
