import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { vigilarVersion } from './utils/versionNueva';
import { recargarUnaVez, reportarError } from './components/ErrorDeCarga';
import App from './App.tsx';
import './index.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
// Si falla la carga de una parte de la web (versión vieja abierta), recarga sola en lugar de quedar en blanco
window.addEventListener('vite:preloadError', (e) => {
  e.preventDefault();
  reportarError((e as unknown as { payload?: unknown }).payload ?? 'preloadError', 'vite:preloadError');
  recargarUnaVez();
});
window.addEventListener('error', (e) => reportarError(e.error ?? e.message, 'window.error'));
window.addEventListener('unhandledrejection', (e) => reportarError(e.reason, 'promesa sin manejar'));
vigilarVersion();
