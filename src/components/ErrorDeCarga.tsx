import React from 'react';

/** Errores típicos cuando se publicó una versión nueva y el celular tiene la vieja abierta */
export const esErrorDeVersion = (e: unknown) =>
  /dynamically imported module|Importing a module script failed|Failed to fetch|Loading chunk|ChunkLoadError|error loading dynamically|MIME type/i.test(
    String((e as Error)?.message ?? e)
  );

/** Recarga una sola vez por minuto (evita quedar en un bucle de recargas) */
export function recargarUnaVez(): boolean {
  try {
    const ultima = Number(sessionStorage.getItem('recarga_por_error') || 0);
    if (Date.now() - ultima < 60_000) return false;
    sessionStorage.setItem('recarga_por_error', String(Date.now()));
  } catch {
    /* sin storage: recargamos igual */
  }
  location.reload();
  return true;
}

type Estado = { error: unknown };

/** Si una pantalla falla al cargar, en lugar de quedar en blanco recarga sola o muestra un botón. */
export default class ErrorDeCarga extends React.Component<{ children: React.ReactNode }, Estado> {
  state: Estado = { error: null };

  static getDerivedStateFromError(error: unknown): Estado {
    return { error };
  }

  componentDidCatch(error: unknown) {
    console.error(error);
    if (esErrorDeVersion(error)) recargarUnaVez();
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="min-h-[60vh] flex items-center justify-center p-6">
        <div className="max-w-sm text-center bg-white border border-slate-200 rounded-2xl p-6 shadow-sm">
          <p className="font-bold text-navy-900 text-lg">No se pudo cargar la página</p>
          <p className="text-sm text-slate-500 mt-1">Puede ser la conexión o que la web se actualizó. Probá recargando.</p>
          <button
            onClick={() => location.reload()}
            className="mt-4 w-full bg-green-500 hover:bg-green-400 text-green-950 font-bold py-3 rounded-xl"
          >
            Recargar
          </button>
        </div>
      </div>
    );
  }
}
