import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { actualizarAlPublicar } from './pwa';
import './styles.css';

// Evita el gesto nativo de pellizco/zoom en iOS Safari cuando corre como PWA.
if (typeof document !== 'undefined') {
  const bloquearGesto = (evento: Event) => {
    evento.preventDefault();
  };
  for (const tipo of ['gesturestart', 'gesturechange', 'gestureend']) {
    document.addEventListener(tipo, bloquearGesto, { passive: false });
  }
}

// Con `skipWaiting` + `clientsClaim` el worker nuevo toma el control en cuanto
// se publica; esto recarga la pestaña una vez para que se vea el shell nuevo.
if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
  actualizarAlPublicar();
}

const contenedor = document.getElementById('root');

if (!contenedor) {
  throw new Error('Falta el elemento #root en index.html');
}

createRoot(contenedor).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
