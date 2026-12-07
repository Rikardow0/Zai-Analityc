import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App.tsx';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import { FirebaseProvider } from './contexts/FirebaseContext.tsx';
import './index.css';

declare global {
  interface Window {
    __ZAI_BOOTED__?: boolean;
  }
}

const rootEl = document.getElementById('root');
if (rootEl) {
  window.__ZAI_BOOTED__ = true;
  createRoot(rootEl).render(
    <ErrorBoundary>
      <FirebaseProvider>
        <App />
      </FirebaseProvider>
    </ErrorBoundary>
  );
}

// Manage Service Worker safely after mount so restricted iframe/privacy environments never block startup.
window.addEventListener('load', () => {
  try {
    if (!('serviceWorker' in navigator) || !navigator.serviceWorker) return;
    if (!/^https?:$/.test(window.location.protocol)) return;

    if (import.meta.env.PROD) {
      registerSW({
        immediate: true,
        onNeedRefresh() {
          window.location.reload();
        },
      });
    } else {
      navigator.serviceWorker
        .getRegistrations()
        .then((regs) => Promise.all(regs.map((r) => r.unregister())))
        .catch(() => {});
    }
  } catch (err) {
    console.warn('Service worker setup skipped:', err);
  }
});
