import React, { useEffect, useState } from 'react';
import { Download, Loader2, Printer, RefreshCw, X } from 'lucide-react';
import { DatosCarnet, descargarCarnetPdf, generarFrenteCarnet } from '../utils/carnet';

/** vistaPrevia: antes de enviar la inscripción. soloVer: panel de escuela (imprimir es solo del admin). En ambos casos no se descarga. */
const CarnetModal: React.FC<{ datos: DatosCarnet; onCerrar: () => void; vistaPrevia?: boolean; soloVer?: boolean }> = ({ datos, onCerrar, vistaPrevia, soloVer }) => {
  const [frente, setFrente] = useState<string | null>(null);
  const [lado, setLado] = useState<'frente' | 'dorso'>('frente');
  const [error, setError] = useState(false);

  useEffect(() => {
    let vivo = true;
    generarFrenteCarnet(datos)
      .then((url) => vivo && setFrente(url))
      .catch(() => vivo && setError(true));
    return () => {
      vivo = false;
    };
  }, [datos]);

  const nombre = `carnet-${datos.apellido}-${datos.nombre}`.toLowerCase().replace(/\s+/g, '-');
  const [armandoPdf, setArmandoPdf] = useState(false);

  const imprimir = async () => {
    if (!frente) return;
    setArmandoPdf(true);
    try {
      await descargarCarnetPdf(frente, nombre, `Carnet de ${datos.apellido}, ${datos.nombre} — ${datos.escuela}`);
    } finally {
      setArmandoPdf(false);
    }
  };

  const descargar = () => {
    const a = document.createElement('a');
    if (lado === 'frente' && frente) {
      a.href = frente;
      a.download = `${nombre}-frente.jpg`;
    } else {
      a.href = '/carnet/dorso.jpg';
      a.download = `${nombre}-dorso.jpg`;
    }
    a.click();
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-3" onClick={onCerrar}>
      <div className="w-full max-w-3xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between mb-2 text-white">
          <p className="font-semibold">{vistaPrevia ? 'Así va a quedar el carnet' : `Carnet de ${datos.nombre}`}</p>
          <button onClick={onCerrar} className="p-2 rounded-full hover:bg-white/10" aria-label="Cerrar">
            <X />
          </button>
        </div>

        <div className="rounded-xl overflow-hidden shadow-2xl bg-gray-800 aspect-[1344/756] flex items-center justify-center">
          {lado === 'dorso' ? (
            <img src="/carnet/dorso.jpg" alt="Dorso del carnet" className="w-full h-full object-contain" />
          ) : frente ? (
            <img src={frente} alt="Frente del carnet" className="w-full h-full object-contain" />
          ) : error ? (
            <p className="text-white text-sm">No se pudo armar el carnet.</p>
          ) : (
            <Loader2 className="animate-spin text-white" />
          )}
        </div>

        <div className="flex flex-wrap gap-2 justify-center mt-3">
          <button
            onClick={() => setLado(lado === 'frente' ? 'dorso' : 'frente')}
            className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-white text-gray-800 text-sm font-medium"
          >
            <RefreshCw size={16} /> Ver {lado === 'frente' ? 'dorso' : 'frente'}
          </button>
          {!vistaPrevia && !soloVer && (<>
          <button
            onClick={imprimir}
            disabled={!frente || armandoPdf}
            className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-green-600 text-white text-sm font-medium disabled:opacity-50"
          >
            {armandoPdf ? <Loader2 size={16} className="animate-spin" /> : <Printer size={16} />} Descargar para imprimir (PDF)
          </button>
          <button
            onClick={descargar}
            disabled={lado === 'frente' && !frente}
            className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-white/15 hover:bg-white/25 text-white text-sm font-semibold disabled:opacity-50"
          >
            <Download size={16} /> Imagen del {lado}
          </button>
          </>)}
          {vistaPrevia && (
            <button onClick={onCerrar} className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-green-500 text-green-950 text-sm font-bold">
              Está bien, volver
            </button>
          )}
        </div>
        {vistaPrevia ? (
          <p className="text-center text-xs text-white/80 mt-2">
            Es una vista previa. Si algo está mal, corregilo antes de enviar. El carnet es válido cuando la escuela aprueba la inscripción.
          </p>
        ) : datos.pendiente && (
          <p className="text-center text-xs text-white/80 mt-2">
            El carnet es válido cuando la escuela aprueba la inscripción.
          </p>
        )}
      </div>
    </div>
  );
};

export default CarnetModal;
