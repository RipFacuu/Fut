import React, { useEffect, useRef, useState } from 'react';
import { CheckCircle2, Camera, ScanLine, Loader2, CreditCard, ShieldCheck, HeartPulse, Image as ImageIcon, Lock } from 'lucide-react';
import { ANTECEDENTES, DECLARACION, FichaMedica, fichaVacia } from '../utils/fichaMedica';
import { leerDni, comprimirFoto, comprimirDocumento } from '../utils/dni';
import CarnetModal from '../components/CarnetModal';
import { EscuelaPublica, LIGAS_ESCUELAS, escuelasPublicas, inscribirJugador, jugadorYaInscripto, leerCarnetIA, subirFotoJugador } from '../services/escuelasService';

const inputCls =
  'w-full bg-white border border-slate-300 rounded-xl px-3.5 py-3 text-[15px] text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-navy-500 focus:ring-2 focus:ring-navy-100';

const lockCls = ' bg-slate-100 text-slate-600 cursor-not-allowed';

const Paso: React.FC<{ n: number; titulo: string; children: React.ReactNode }> = ({ n, titulo, children }) => (
  <section data-reveal className="bg-white rounded-2xl p-4 sm:p-6 shadow-[0_1px_2px_rgba(15,23,42,.06),0_8px_24px_rgba(15,23,42,.05)]">
    <h2 className="flex items-center gap-3 font-sans text-base sm:text-lg font-bold text-slate-900 tracking-normal mb-4">
      <span className="w-7 h-7 rounded-full bg-navy-900 text-white text-sm font-bold flex items-center justify-center">{n}</span>
      {titulo}
    </h2>
    {children}
  </section>
);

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
  // Primero se elige la liga y después aparecen solo sus escuelas
  const [ligaId, setLigaId] = useState<number | null>(null);
  const [form, setForm] = useState(vacio);
  const [ficha, setFicha] = useState<FichaMedica>(fichaVacia);
  const acepta = ficha.acepta;
  const setF = (campo: keyof FichaMedica) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
    setFicha((f) => ({ ...f, [campo]: e.target.value }));
  const setAntecedente = (key: string, valor: boolean) =>
    setFicha((f) => ({ ...f, antecedentes: { ...f.antecedentes, [key]: valor } }));
  const sinAntecedentes = () =>
    setFicha((f) => ({ ...f, antecedentes: Object.fromEntries(ANTECEDENTES.map((a) => [a.key, false])) }));
  const respondidos = ANTECEDENTES.filter((a) => typeof ficha.antecedentes[a.key] === 'boolean').length;
  const hayPositivos = ANTECEDENTES.some((a) => ficha.antecedentes[a.key]);
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState('');
  const [vistaPrevia, setVistaPrevia] = useState(false);
  // Mensaje de "listo" que queda donde está el botón de enviar (no se sube la pantalla)
  const [enviadoOk, setEnviadoOk] = useState<{ jugador: string; revision: boolean } | null>(null);
  const [escaneando, setEscaneando] = useState(false);
  const [dniMsg, setDniMsg] = useState<{ ok: boolean; texto: string } | null>(null);
  const [foto, setFoto] = useState<File | null>(null);
  const [fotoPreview, setFotoPreview] = useState<string | null>(null);
  const escuelaRef = useRef<HTMLSelectElement>(null);

  const [documento, setDocumento] = useState<File | null>(null);
  const [docPreview, setDocPreview] = useState<string | null>(null);
  // Código del DNI leído: los datos del chico quedan bloqueados y el servidor los vuelve a tomar de acá
  const [codigoDni, setCodigoDni] = useState<string | null>(null);
  // Lectura del carnet viejo guardada en el servidor: también bloquea DNI y fecha
  const [lecturaCarnet, setLecturaCarnet] = useState<string | null>(null);
  const bloqueado = !!codigoDni || !!lecturaCarnet;
  // Nombre tomado del documento: queda bloqueado (así el autocompletar del celular no lo pisa) hasta que tocan "Corregir nombre"
  const [nombreBloqueado, setNombreBloqueado] = useState(false);

  const quitarDocumento = () => {
    setNombreBloqueado(false);
    setCodigoDni(null);
    setLecturaCarnet(null);
    setForm((f) => ({ ...f, dni: '', fechaNacimiento: '' }));
    setDocumento(null);
    setDocPreview((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return null;
    });
  };
  // Otro chico: se borra todo lo del anterior, también los datos del padre (queda solo la escuela)
  const limpiarJugador = () => {
    setForm((f) => ({ ...vacio, escuelaId: f.escuelaId }));
    setNombreBloqueado(false);
    setCodigoDni(null);
    setLecturaCarnet(null);
    setFicha(fichaVacia());
    setFoto(null);
    setFotoPreview(null);
  };
  const empezarOtro = () => {
    limpiarJugador();
    quitarDocumento();
    setDniMsg(null);
  };
  const [etapaLectura, setEtapaLectura] = useState<'codigo' | 'texto' | 'ia'>('codigo');
  const SIN_CODIGO = 'De este documento no podemos tomar la fecha de nacimiento. Sacale una foto al carnet de la liga del año pasado, al DNI del chico (al frente donde está el código de barras, o el DNI nuevo con QR) o una captura del DNI digital de Mi Argentina.';

  const normEsc = (x: string) => x.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  const buscarEscuela = (nombre: string) =>
    escuelas.find((e) => normEsc(e.nombre) === normEsc(nombre)) ||
    escuelas.find((e) => normEsc(nombre).includes(normEsc(e.nombre)) || normEsc(e.nombre).includes(normEsc(nombre)));

  const escanear = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const archivo = e.target.files?.[0];
    e.target.value = '';
    if (!archivo) return;
    setEnviadoOk(null);
    // Si ya se escaneó el DNI, un segundo documento (carnet viejo) no lo pisa
    const yaHayDni = !!codigoDni;
    // DNI del chico que ya estaba cargado: si el documento nuevo es de otro chico, se empieza de cero
    const dniAnterior = form.dni.replace(/\D/g, '');
    const guardarDoc = () => {
      setDocumento(archivo);
      setDocPreview((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return URL.createObjectURL(archivo);
      });
    };
    if (!yaHayDni) guardarDoc();
    setEscaneando(true);
    setEtapaLectura('codigo');
    setDniMsg(null);
    try {
      const datos = await leerDni(archivo, (etapa) => setEtapaLectura(etapa));
      const conCodigo = datos?.origen === 'codigo' && !!datos.codigo && !!datos.dni && !!datos.fechaNacimiento;
      if (datos && conCodigo) {
        const { escuela, origen: _o, codigo, ...campos } = datos;
        if (dniAnterior && dniAnterior !== String(campos.dni).replace(/\D/g, '')) limpiarJugador();
        if (yaHayDni) guardarDoc();
        setForm((f) => {
          const nuevo = { ...f, ...campos };
          const match = escuela && !f.escuelaId ? buscarEscuela(escuela) : undefined;
          if (match) nuevo.escuelaId = String(match.id);
          return nuevo;
        });
        setCodigoDni(codigo!);
        if (campos.nombre || campos.apellido) setNombreBloqueado(true);
        setDniMsg({ ok: true, texto: 'Listo, tomamos los datos del DNI. Si el nombre tiene algún error, lo podés corregir.' });
        return;
      }

      // No es el DNI: probamos leerlo con IA (carnets viejos escritos a mano)
      setEtapaLectura('ia');
      const ia = await leerCarnetIA(archivo);
      const otroChico = !!dniAnterior && !!ia?.dni && ia.dni !== dniAnterior;
      if (otroChico) {
        limpiarJugador();
        guardarDoc();
      }
      if (ia?.es_carnet && ia.lectura_id) {
        if (yaHayDni && !otroChico) {
          // Ya está el DNI: vale el DNI; el carnet queda solo para avisar si la fecha no coincide
          setLecturaCarnet(ia.lectura_id);
          setDniMsg({ ok: true, texto: 'Leímos el carnet. Los datos del DNI ya están cargados y la fecha de nacimiento es la del DNI.' });
          return;
        }
        setLecturaCarnet(ia.lectura_id);
        if (ia.nombre || ia.apellido) setNombreBloqueado(true);
        setForm((f) => {
          const nuevo = { ...f, nombre: ia.nombre || f.nombre, apellido: ia.apellido || f.apellido, dni: ia.dni || '', fechaNacimiento: ia.fecha_nacimiento || '' };
          const match = ia.escuela && !f.escuelaId ? buscarEscuela(ia.escuela) : undefined;
          if (match) nuevo.escuelaId = String(match.id);
          return nuevo;
        });
        setDniMsg({
          ok: true,
          texto: ia.dudoso
            ? 'Tomamos los datos del carnet. Revisá que la fecha y el DNI estén bien: si algo está mal, sacale otra foto más clara o avisale a tu escuela.'
            : 'Listo, tomamos los datos del carnet. Si el nombre tiene algún error lo podés corregir; si la fecha o el DNI están mal, avisale a tu escuela.',
        });
        return;
      }
      // No se pudo leer: si había datos de otro documento, se borran para no mezclar chicos
      if (!yaHayDni && dniAnterior && !otroChico) limpiarJugador();
      const manuscrito = datos?.origen === 'manuscrito';
      const nombre = (ia?.es_carnet && ia.nombre) || (!manuscrito && datos?.nombre) || '';
      const apellido = (ia?.es_carnet && ia.apellido) || (!manuscrito && datos?.apellido) || '';
      const escuelaLeida = (ia?.es_carnet && ia.escuela) || (!manuscrito && datos?.escuela) || '';
      setForm((f) => {
        const nuevo = { ...f, nombre: nombre || f.nombre, apellido: apellido || f.apellido };
        const match = escuelaLeida && !f.escuelaId ? buscarEscuela(escuelaLeida) : undefined;
        if (match) nuevo.escuelaId = String(match.id);
        return nuevo;
      });
      if (yaHayDni && !otroChico) {
        setDniMsg({ ok: true, texto: 'El DNI ya está cargado. No hace falta otro documento.' });
      } else if (ia?.es_carnet) {
        setDniMsg({ ok: false, texto: 'No pudimos leer bien la fecha de nacimiento o el DNI. Podés sacar otra foto más clara (de frente y con buena luz) o enviar igual: el administrador de la liga revisa el carnet y carga la fecha y el DNI. Completá a mano el nombre y el apellido.' });
      } else if (manuscrito) {
        setDniMsg({ ok: false, texto: 'No pudimos leer los datos del carnet. Podés sacar otra foto más clara o enviar igual: el administrador de la liga revisa el carnet y carga la fecha y el DNI. Completá a mano el nombre y el apellido.' });
      } else {
        setDniMsg({ ok: false, texto: SIN_CODIGO });
      }
    } catch {
      setDniMsg({ ok: false, texto: 'No pudimos leer el DNI. Probá con otra foto, con buena luz y de frente.' });
    } finally {
      setEscaneando(false);
    }
  };

  const elegirFoto = (e: React.ChangeEvent<HTMLInputElement>) => {
    const archivo = e.target.files?.[0];
    e.target.value = '';
    if (!archivo) return;
    setEnviadoOk(null);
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

  // Aviso apenas se lee el carnet o el DNI: si ya está inscripto en esa escuela, no se carga dos veces
  const [yaInscripto, setYaInscripto] = useState(false);
  useEffect(() => {
    const dni = form.dni.replace(/\D/g, '');
    if (!form.escuelaId || dni.length < 7) {
      setYaInscripto(false);
      return;
    }
    let vivo = true;
    jugadorYaInscripto(Number(form.escuelaId), dni).then((si) => vivo && setYaInscripto(si));
    return () => {
      vivo = false;
    };
  }, [form.dni, form.escuelaId]);

  const enviar = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    // Validamos todo antes de subir nada (algunos celulares no respetan "required")
    const faltante = !form.escuelaId || !escuelas.some((x) => x.id === Number(form.escuelaId))
      ? 'Elegí la escuela del jugador.'
      : yaInscripto
        ? 'Este jugador ya está inscripto en esta escuela. No hace falta cargarlo de nuevo.'
      : !form.nombre.trim() || !form.apellido.trim()
        ? 'Completá el nombre y apellido del jugador.'
        : !codigoDni && !lecturaCarnet && !documento
          ? 'Falta la foto del carnet del año pasado o del DNI del jugador: la fecha de nacimiento se toma de ahí.'
          : !form.fechaNacimiento && (codigoDni || lecturaCarnet)
            ? 'Completá la fecha de nacimiento.'
            : !foto
              ? 'Falta la foto del jugador.'
              : !form.tutorNombre.trim() || !form.tutorTelefono.trim()
                ? 'Completá los datos del padre, madre o tutor.'
                : !ficha.direccion.trim() || !ficha.obra_social.trim()
                  ? 'Completá la dirección y la obra social en la ficha médica.'
                  : ficha.tel_emergencia.replace(/\D/g, '').length < 6
                    ? 'Completá el teléfono para casos de emergencia.'
                    : respondidos < ANTECEDENTES.length
                      ? `Respondé SÍ o NO en todas las preguntas de la ficha médica (faltan ${ANTECEDENTES.length - respondidos}).`
                      : ficha.firma.trim().length < 3
                        ? 'Escribí tu nombre y apellido como firma de la ficha médica.'
                        : !acepta
                          ? 'Tenés que aceptar la declaración jurada y los términos para continuar.'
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
      const docPath = documento ? await subirFotoJugador(await comprimirDocumento(documento)) : null;
      await inscribirJugador({ ...form, escuelaId: Number(form.escuelaId), fotoPath, ficha, docPath, codigoDni, lecturaCarnet });
      setEnviadoOk({ jugador: `${form.nombre.trim()} ${form.apellido.trim()}`, revision: !codigoDni && !lecturaCarnet });
      setNombreBloqueado(false);
      setForm({ ...vacio, escuelaId: form.escuelaId });
      setFicha(fichaVacia());
      quitarDocumento();
      setFoto(null);
      setFotoPreview(null);
      setDniMsg(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Ocurrió un error.');
    } finally {
      setEnviando(false);
    }
  };

  return (
    <div className="max-w-2xl mx-auto">
      <div className="-mt-4 sm:mt-0 bg-navy-900 text-white sm:rounded-2xl px-5 sm:px-7 pt-6 pb-16 relative overflow-hidden">
        <div className="pointer-events-none absolute -right-16 -bottom-16 w-56 h-56 rounded-full border-[3px] border-white/[0.06]" />
        <span className="anim-fade-up block text-[11px] font-bold tracking-[0.18em] uppercase text-green-400">Inscripción de jugadores</span>
        <h1 style={{ animationDelay: '.08s' }} className="anim-fade-up font-display text-4xl sm:text-5xl font-extrabold uppercase text-white leading-none mt-2 tracking-wide">
          Inscribir jugador
        </h1>
        <p style={{ animationDelay: '.16s' }} className="anim-fade-up text-navy-200 mt-3 text-[15px] leading-relaxed max-w-md">
          Inscribí a tu hijo o hija en su escuela. La escuela revisa la inscripción y la aprueba cuando estén al día los pagos.
        </p>
      </div>
      <div className="px-3 sm:px-0 -mt-10 relative">


      {vistaPrevia && (
        <CarnetModal
          vistaPrevia
          onCerrar={() => setVistaPrevia(false)}
          datos={{
            escuela: escuelas.find((x) => x.id === Number(form.escuelaId))?.nombre ?? '',
            apellido: form.apellido.trim(),
            nombre: form.nombre.trim(),
            fechaNacimiento: form.fechaNacimiento,
            dni: form.dni.replace(/\D/g, ''),
            foto,
            pendiente: true,
          }}
        />
      )}

      <form onSubmit={enviar} className="space-y-3 sm:space-y-4">
        <Paso n={1} titulo="Liga y escuela *">
          <div className="grid grid-cols-2 gap-2 mb-3">
            {LIGAS_ESCUELAS.map((l) => (
              <button
                key={l.id}
                type="button"
                onClick={() => {
                  if (ligaId === l.id) return;
                  setLigaId(l.id);
                  setForm((f) => ({ ...f, escuelaId: '' }));
                }}
                className={
                  'rounded-xl border-2 py-3 px-2 text-sm font-bold transition-colors ' +
                  (ligaId === l.id ? 'border-navy-900 bg-navy-900 text-white' : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300')
                }
              >
                {l.nombre}
              </button>
            ))}
          </div>
          <select
            disabled={!ligaId}
            ref={escuelaRef}
            className={`${inputCls} ${error && !form.escuelaId ? 'border-red-400 ring-2 ring-red-200' : ''}`}
            value={form.escuelaId}
            onChange={set('escuelaId')}
            required
          >
            <option value="">{ligaId ? 'Elegí la escuela' : 'Primero elegí la liga'}</option>
            {escuelas.filter((e) => e.liga_id === ligaId).map((e) => (
              <option key={e.id} value={e.id}>
                {e.nombre}
              </option>
            ))}
          </select>
        </Paso>

        <Paso n={2} titulo="Datos del jugador">
         <div className="space-y-3">
          <label
            className={
              'flex items-center justify-center gap-2 w-full rounded-xl py-4 cursor-pointer font-semibold transition-colors ' +
              (escaneando || !form.escuelaId ? 'bg-slate-100 text-slate-400 pointer-events-none' : 'bg-navy-900 text-white hover:bg-navy-800')
            }
          >
            {escaneando ? <Loader2 className="animate-spin" size={20} /> : <ScanLine size={20} />}
            {escaneando ? (etapaLectura === 'ia' ? 'Leyendo el carnet…' : etapaLectura === 'texto' ? 'Leyendo los datos de la imagen…' : 'Leyendo DNI…') : 'Sacale una foto al DNI o al carnet'}
            {/* capture abre la cámara directo (en Android, sin esto solo aparece la galería) */}
            <input type="file" accept="image/*" capture="environment" className="hidden" onChange={escanear} disabled={escaneando || !form.escuelaId} />
          </label>
          {!form.escuelaId && <p className="text-xs font-semibold text-amber-700 text-center -mt-1">Primero elegí la escuela del jugador (paso 1).</p>}
          <p className="text-xs text-slate-500 text-center -mt-1">
            Sirve el carnet de la liga del año pasado o el DNI (de tarjeta o digital de Mi Argentina). De ahí se toman el DNI y la fecha de nacimiento.{' '}
            <label className="text-navy-800 font-semibold underline cursor-pointer whitespace-nowrap">
              Usar una foto de la galería
              <input type="file" accept="image/*" className="hidden" onChange={escanear} disabled={escaneando || !form.escuelaId} />
            </label>
          </p>
          {yaInscripto ? (
            <div className="p-3 rounded-lg text-sm bg-red-50 border border-red-200 text-red-700 font-medium">
              Este jugador (DNI {form.dni}) <b>ya está inscripto</b> en {escuelas.find((x) => x.id === Number(form.escuelaId))?.nombre ?? 'esta escuela'}. No hace falta cargarlo de nuevo.
              Si querés inscribir a otro chico, tocá "Borrar los datos y cargar otro jugador".
            </div>
          ) : dniMsg && (
            <div className={'p-3 rounded-lg text-sm ' + (dniMsg.ok ? 'bg-green-50 text-green-700' : 'bg-yellow-50 text-yellow-800')}>
              {dniMsg.texto}
            </div>
          )}
          {(form.nombre || form.apellido || form.dni || documento || foto) && !escaneando && (
            <button type="button" onClick={empezarOtro} className="self-center text-xs font-semibold text-slate-500 hover:text-navy-800 underline">
              Borrar los datos y cargar otro jugador
            </button>
          )}
          {docPreview && (
            <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 p-2.5">
              <img src={docPreview} alt="Documento" className="w-16 h-12 object-cover rounded-lg border border-slate-200" />
              <div className="flex-1 min-w-0">
                <p className="text-sm font-semibold text-slate-800">Foto del documento adjunta</p>
                <p className="text-xs text-slate-500">Se guarda con la inscripción y la ve la escuela.</p>
              </div>
              <button type="button" onClick={quitarDocumento} className="text-xs font-semibold text-slate-500 hover:text-red-600 px-2 py-1">
                Quitar
              </button>
            </div>
          )}
          {bloqueado && (
            <div className="flex items-start gap-2 rounded-xl bg-green-50 border border-green-200 p-3 text-sm text-green-800">
              <Lock size={16} className="flex-shrink-0 mt-0.5" />
              <span>
                <b>Datos tomados del {codigoDni ? 'DNI' : 'carnet'}.</b> El DNI y la fecha de nacimiento no se pueden modificar. El nombre y el apellido sí, por si
                tienen algún error.
              </span>
            </div>
          )}
          <div className="grid gap-3 sm:grid-cols-2">
            {/* Sin autocompletar: el celular ponía el nombre del padre en lugar del del chico */}
            <input className={nombreBloqueado ? inputCls.replace('bg-white', '') + lockCls : inputCls} placeholder="Nombre del jugador *" value={form.nombre} onChange={set('nombre')} readOnly={nombreBloqueado} required autoComplete="off" name="jugador-nom" data-lpignore="true" />
            <input className={nombreBloqueado ? inputCls.replace('bg-white', '') + lockCls : inputCls} placeholder="Apellido del jugador *" value={form.apellido} onChange={set('apellido')} readOnly={nombreBloqueado} required autoComplete="off" name="jugador-ape" data-lpignore="true" />
            {nombreBloqueado && (
              <button type="button" onClick={() => setNombreBloqueado(false)} className="-mt-1 text-xs font-semibold text-navy-800 underline self-start">
                ¿El nombre tiene un error? Corregir nombre
              </button>
            )}
            {/* DNI y fecha: no son campos de texto, así nadie los puede cambiar (en iPhone la fecha se abría igual) */}
            <div>
              <p className="block text-xs font-semibold text-slate-500 mb-1 ml-1">DNI</p>
              <div className={inputCls.replace('bg-white', '') + lockCls + ' flex items-center justify-between select-none'} aria-label="DNI">
                <span className={form.dni ? 'text-slate-700' : 'text-slate-400'}>{form.dni || 'Se completa al escanear'}</span>
                {bloqueado && <Lock size={15} className="text-slate-400 shrink-0" />}
              </div>
            </div>
            <div>
              <p className="block text-xs font-semibold text-slate-500 mb-1 ml-1">Fecha de nacimiento (se toma del {lecturaCarnet && !codigoDni ? 'carnet' : 'DNI'})</p>
              <div className={inputCls.replace('bg-white', '') + lockCls + ' flex items-center justify-between select-none'} aria-label="Fecha de nacimiento">
                <span className={form.fechaNacimiento ? 'text-slate-700' : 'text-slate-400'}>
                  {form.fechaNacimiento ? form.fechaNacimiento.split('-').reverse().join('/') : 'Se completa al escanear'}
                </span>
                {bloqueado && <Lock size={15} className="text-slate-400 shrink-0" />}
              </div>
              {anio && <p className="text-xs text-slate-500 mt-1 ml-1">Categoría <b>{anio}</b></p>}
            </div>
          </div>
          <div>
            <p className="text-xs font-semibold text-slate-500 mb-1 ml-1">Foto del jugador *</p>
            <div className="flex items-center gap-4 rounded-xl border border-dashed border-slate-300 p-3">
              <div className="w-20 h-20 rounded-xl bg-slate-100 overflow-hidden flex items-center justify-center shrink-0">
                {fotoPreview ? (
                  <img src={fotoPreview} alt="Foto del jugador" className="w-full h-full object-cover" />
                ) : (
                  <Camera className="text-slate-400" />
                )}
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-sm text-slate-500 mb-2">De frente, que se vea bien la cara</p>
                <div className="flex flex-wrap gap-2">
                  <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-navy-900 text-white text-sm font-semibold cursor-pointer active:scale-[0.98] transition">
                    <Camera size={16} /> {foto ? 'Sacar otra' : 'Sacar foto'}
                    <input type="file" accept="image/*" capture="user" className="hidden" onChange={elegirFoto} />
                  </label>
                  <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-100 text-slate-700 text-sm font-semibold cursor-pointer active:scale-[0.98] transition">
                    <ImageIcon size={16} /> Galería
                    <input type="file" accept="image/*" className="hidden" onChange={elegirFoto} />
                  </label>
                </div>
              </div>
            </div>
          </div>
         </div>
        </Paso>

        <Paso n={3} titulo="Padre, madre o tutor">
          <div className="grid gap-3 sm:grid-cols-2">
            <input
              className={inputCls}
              placeholder="Nombre y apellido *"
              value={form.tutorNombre}
              onChange={set('tutorNombre')}
              required
              autoComplete="off"
              name="tutor-nom"
              data-lpignore="true"
            />
            <input
              className={inputCls}
              placeholder="Teléfono / WhatsApp *"
              inputMode="tel"
              value={form.tutorTelefono}
              onChange={set('tutorTelefono')}
              required
              autoComplete="off"
              name="tutor-tel"
            />
            <input
              className={inputCls + ' sm:col-span-2'}
              type="email"
              placeholder="Email (opcional)"
              value={form.tutorEmail}
              onChange={set('tutorEmail')}
              autoComplete="off"
              name="tutor-mail"
            />
          </div>
        </Paso>

        <Paso n={4} titulo="Ficha médica">
          <p className="text-sm text-slate-500 -mt-2 mb-4 flex items-start gap-2">
            <HeartPulse size={18} className="text-red-500 flex-shrink-0 mt-0.5" />
            Declaración jurada de antecedentes clínicos. Solo la ve la escuela del jugador.
          </p>
          <div className="grid gap-3 sm:grid-cols-6">
            <input className={inputCls + ' sm:col-span-4'} placeholder="Dirección *" value={ficha.direccion} onChange={setF('direccion')} />
            <input className={inputCls + ' sm:col-span-2'} placeholder="Código postal" inputMode="numeric" value={ficha.cp} onChange={setF('cp')} />
            <input className={inputCls + ' sm:col-span-3'} placeholder="Teléfono fijo (opcional)" inputMode="tel" value={ficha.telefono} onChange={setF('telefono')} />
            <input className={inputCls + ' sm:col-span-3'} placeholder="Obra social * (o “No tiene”)" value={ficha.obra_social} onChange={setF('obra_social')} />
            <input className={inputCls + ' sm:col-span-3'} placeholder="Altura (ej: 1,40 m)" value={ficha.altura} onChange={setF('altura')} />
            <input className={inputCls + ' sm:col-span-3'} placeholder="Peso (ej: 35 kg)" value={ficha.peso} onChange={setF('peso')} />
            <input className={inputCls + ' sm:col-span-6'} placeholder="Teléfono en caso de emergencia *" inputMode="tel" value={ficha.tel_emergencia} onChange={setF('tel_emergencia')} />
            <input className={inputCls + ' sm:col-span-3'} placeholder="Servicio de emergencia (ej: Urgencias)" value={ficha.servicio_emergencia} onChange={setF('servicio_emergencia')} />
            <input className={inputCls + ' sm:col-span-3'} placeholder="Teléfono del servicio" inputMode="tel" value={ficha.tel_servicio_emergencia} onChange={setF('tel_servicio_emergencia')} />
          </div>

          <div className="mt-6 flex items-end justify-between gap-3">
            <div>
              <p className="font-semibold text-slate-900">¿Padece alguna alteración o enfermedad? *</p>
              <p className="text-xs text-slate-500 mt-0.5">{respondidos} de {ANTECEDENTES.length} respondidas</p>
            </div>
            <button
              type="button"
              onClick={sinAntecedentes}
              className="text-xs font-semibold text-navy-800 bg-navy-50 hover:bg-navy-100 px-3 py-2 rounded-lg whitespace-nowrap"
            >
              Todo NO
            </button>
          </div>
          <ul className="mt-3 divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
            {ANTECEDENTES.map((a) => {
              const v = ficha.antecedentes[a.key];
              return (
                <li key={a.key} className={'flex items-center gap-3 px-3 py-2.5 ' + (v === true ? 'bg-red-50/60' : '')}>
                  <span className="flex-1 text-sm text-slate-800 leading-snug">{a.label}</span>
                  <div className="flex rounded-lg bg-slate-100 p-0.5 flex-shrink-0">
                    {[true, false].map((op) => (
                      <button
                        key={String(op)}
                        type="button"
                        onClick={() => setAntecedente(a.key, op)}
                        className={
                          'w-11 py-1.5 rounded-md text-xs font-bold transition-colors ' +
                          (v === op
                            ? op
                              ? 'bg-red-500 text-white shadow-sm'
                              : 'bg-navy-900 text-white shadow-sm'
                            : 'text-slate-500')
                        }
                      >
                        {op ? 'SÍ' : 'NO'}
                      </button>
                    ))}
                  </div>
                </li>
              );
            })}
          </ul>
          {hayPositivos && (
            <textarea
              className={inputCls + ' mt-3 min-h-[80px]'}
              placeholder="Contanos brevemente lo que marcaste con SÍ (opcional)"
              value={ficha.detalle_antecedentes}
              onChange={setF('detalle_antecedentes')}
            />
          )}
          <input
            className={inputCls + ' mt-3'}
            placeholder="¿Toma alguna medicación? ¿Cuál? (si no, “No”)"
            value={ficha.medicacion}
            onChange={setF('medicacion')}
          />

          <div className="mt-6 rounded-xl bg-slate-50 border border-slate-200 p-4">
            <p className="text-xs text-slate-600 leading-relaxed">{DECLARACION}</p>
            <input
              className={inputCls + ' mt-4'}
              placeholder="Firma: nombre y apellido del padre, madre o tutor *"
              value={ficha.firma}
              onChange={setF('firma')}
            />
            <label className="flex items-start gap-3 text-sm text-slate-700 mt-4 cursor-pointer">
              <input
                type="checkbox"
                className="mt-0.5 w-5 h-5 accent-green-600 flex-shrink-0"
                checked={acepta}
                onChange={(e) => setFicha((f) => ({ ...f, acepta: e.target.checked }))}
              />
              <span>
                Soy el padre, madre o tutor. Acepto la declaración jurada y autorizo a la escuela y a la liga a usar estos datos
                solo para la inscripción y la lista de buena fe.
              </span>
            </label>
          </div>
        </Paso>

        {error && <div className="anim-fade-in p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm font-medium">{error}</div>}

        <button
          type="button"
          onClick={() => setVistaPrevia(true)}
          disabled={yaInscripto || !form.escuelaId || !form.nombre.trim() || !form.apellido.trim() || !form.dni || !form.fechaNacimiento}
          className="w-full flex items-center justify-center gap-2 bg-white border-2 border-navy-900 text-navy-900 text-base font-bold py-3.5 rounded-xl disabled:opacity-40"
        >
          <CreditCard size={19} /> Ver carnet antes de enviar
        </button>

        {enviadoOk ? (
          <div className="anim-pop rounded-xl bg-green-600 text-white p-4 text-center shadow-sm">
            <p className="flex items-center justify-center gap-2 text-lg font-bold">
              <CheckCircle2 size={22} /> ¡Listo! Inscripción enviada
            </p>
            <p className="text-sm text-green-50 mt-1">
              {enviadoOk.jugador} quedó <b>pendiente de aprobación</b>
              {enviadoOk.revision ? ': el administrador revisa el carnet y carga la fecha y el DNI.' : '.'} Para inscribir a otro chico, escaneá su carnet arriba.
            </p>
          </div>
        ) : (
          <button
            disabled={enviando || yaInscripto}
            className="w-full bg-green-500 hover:bg-green-400 text-green-950 text-base font-bold py-4 rounded-xl disabled:opacity-50 shadow-sm transition-colors"
          >
            {enviando ? 'Enviando…' : 'Enviar inscripción'}
          </button>
        )}
      </form>

      <p className="flex items-center justify-center gap-1.5 text-xs text-slate-400 mt-4 mb-6">
        <ShieldCheck size={14} /> Tus datos se usan solo para la inscripción en la liga.
      </p>
      </div>
    </div>
  );
};

export default InscripcionPage;
