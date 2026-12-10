import { defineConfig } from 'vite';

export default defineConfig({
  // Rutas relativas: el resultado de `npm run lab:build` funciona en cualquier hosting estático.
  base: './',
  server: { host: true },
  preview: { host: true },
  build: { target: 'es2022' },
});
