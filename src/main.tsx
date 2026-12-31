import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';

createRoot(document.getElementById('root')!).render(<App />);

// Register the Service Worker immediately in production or localhost
// (without waiting for slow external font requests on window.load)
// so Chrome recognizes Career Desk as installable right away.
const isLocalhost =
  typeof window !== 'undefined' &&
  (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1');

if ('serviceWorker' in navigator && (import.meta.env.PROD || isLocalhost)) {
  navigator.serviceWorker
    .register('/sw.js', { scope: '/' })
    .then((registration) => {
      registration.addEventListener('updatefound', () => {
        const installing = registration.installing;
        if (!installing) return;
        installing.addEventListener('statechange', () => {
          if (installing.state === 'installed' && navigator.serviceWorker.controller) {
            // Activate updated static cache cleanly without interrupting active form input.
            installing.postMessage({ type: 'SKIP_WAITING' });
          }
        });
      });
    })
    .catch(() => {
      // Ignore SW registration failures silently so the app always loads normally.
    });
}
