/**
 * Si se publicó una versión nueva de la web, recarga la página.
 * Evita que alguien con la web abierta desde antes siga usando la versión vieja (pasa mucho en el celular).
 */
const scriptActual = () =>
  Array.from(document.querySelectorAll<HTMLScriptElement>('script[type="module"][src]'))
    .map((s) => new URL(s.src, location.href).pathname)
    .find((p) => /\/assets\/index-[^/]+\.js$/.test(p));

let revisando = false;
export async function recargarSiHayVersionNueva(): Promise<void> {
  if (revisando || import.meta.env.DEV) return;
  const actual = scriptActual();
  if (!actual) return;
  revisando = true;
  try {
    const html = await (await fetch('/?v=' + Date.now(), { cache: 'no-store' })).text();
    const nuevo = html.match(/\/assets\/index-[^"']+\.js/)?.[0];
    // Nunca recarga si hay algo escrito (no perder un formulario a medio completar)
    const hayDatos = Array.from(document.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>('input:not([type=hidden]):not([type=checkbox]):not([type=radio]), textarea')).some((el) => el.value.trim() !== '');
    if (nuevo && nuevo !== actual && !hayDatos) location.reload();
  } catch {
    /* sin conexión: se revisa la próxima vez */
  } finally {
    revisando = false;
  }
}

export function vigilarVersion(): void {
  recargarSiHayVersionNueva();
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') recargarSiHayVersionNueva();
  });
}
