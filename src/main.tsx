import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { ErrorBoundary } from './components/ErrorBoundary';
import './index.css';

if (typeof window !== 'undefined') {
  window.addEventListener('error', (event) => {
    console.error('[LI.MUR PROJECT][GlobalError]', event.error || event.message);
  });
  window.addEventListener('unhandledrejection', (event) => {
    console.error('[LI.MUR PROJECT][UnhandledRejection]', event.reason);
  });
}

function collectLoadedStaticAssetUrls(): string[] {
  const urls = new Set<string>();
  const origin = window.location.origin;

  const pushIfSameOrigin = (rawUrl: string | null | undefined) => {
    if (!rawUrl) return;
    try {
      const parsed = new URL(rawUrl, window.location.href);
      if (parsed.origin === origin && !parsed.pathname.endsWith('/sw.js')) {
        urls.add(parsed.href);
      }
    } catch {
      // ignore invalid URL
    }
  };

  document.querySelectorAll<HTMLScriptElement>('script[src]').forEach((el) => {
    pushIfSameOrigin(el.src);
  });

  document
    .querySelectorAll<HTMLLinkElement>('link[href]')
    .forEach((el) => {
      const rel = (el.rel || '').toLowerCase();
      if (
        rel.includes('stylesheet') ||
        rel.includes('modulepreload') ||
        rel.includes('icon') ||
        rel.includes('manifest')
      ) {
        pushIfSameOrigin(el.href);
      }
    });

  if (typeof performance !== 'undefined' && typeof performance.getEntriesByType === 'function') {
    const entries = performance.getEntriesByType('resource') as PerformanceResourceTiming[];
    entries.forEach((entry) => {
      pushIfSameOrigin(entry.name);
    });
  }

  return Array.from(urls);
}

function registerServiceWorker(): void {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) {
    return;
  }

  window.addEventListener('load', () => {
    navigator.serviceWorker
      .register('./sw.js', { scope: './' })
      .then((registration) => {
        const warmCache = () => {
          const worker = registration.active || navigator.serviceWorker.controller;
          if (!worker) return;
          const urls = collectLoadedStaticAssetUrls();
          if (urls.length > 0) {
            worker.postMessage({ type: 'WARM_CACHE', urls });
          }
        };

        if (registration.active) {
          warmCache();
        } else {
          navigator.serviceWorker.ready
            .then((readyReg) => {
              const worker = readyReg.active || navigator.serviceWorker.controller;
              if (!worker) return;
              const urls = collectLoadedStaticAssetUrls();
              if (urls.length > 0) {
                worker.postMessage({ type: 'WARM_CACHE', urls });
              }
            })
            .catch(() => {
              // ignore
            });
        }

        registration.addEventListener('updatefound', () => {
          const installing = registration.installing;
          if (!installing) return;
          installing.addEventListener('statechange', () => {
            if (installing.state === 'installed' && navigator.serviceWorker.controller) {
              installing.postMessage({ type: 'SKIP_WAITING' });
            }
          });
        });
      })
      .catch((error) => {
        console.warn('[LIMUR PROJECT][PWA] Service Worker registration failed:', error);
      });
  });
}

registerServiceWorker();

const rootEl = document.getElementById('root');
if (rootEl) {
  createRoot(rootEl).render(
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  );
}
