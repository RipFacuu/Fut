import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { vigilarVersion } from './utils/versionNueva';
import { recargarUnaVez } from './components/ErrorDeCarga';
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
  recargarUnaVez();
});
vigilarVersion();
