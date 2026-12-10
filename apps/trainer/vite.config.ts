import { defineConfig } from 'vite';
import { offlineServiceWorker } from './build/offlineServiceWorker';

export default defineConfig({
  // Rutas relativas: la compilación funciona en cualquier hosting estático, incluso en una subcarpeta.
  base: './',
  plugins: [offlineServiceWorker()],
  server: { host: true, port: 5174, strictPort: true },
  preview: { host: true, port: 4174, strictPort: true },
  build: { target: 'es2022' },
});
