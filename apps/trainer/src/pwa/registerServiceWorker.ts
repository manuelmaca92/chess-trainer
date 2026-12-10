/**
 * Registra el service worker que genera la compilación (build/offlineServiceWorker.ts).
 * Solo en producción, y el navegador solo lo acepta en HTTPS o localhost.
 */
export function registerServiceWorker(): void {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;
  window.addEventListener('load', () => {
    void navigator.serviceWorker.register('./sw.js');
  });
}
