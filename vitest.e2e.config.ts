import { defineConfig } from 'vitest/config';

/** Pruebas de punta a punta con Stockfish real: más lentas, por eso van aparte. */
export default defineConfig({
  test: {
    include: ['packages/*/test/**/*.e2e.test.ts', 'apps/*/test/**/*.e2e.test.ts'],
    testTimeout: 180_000,
    hookTimeout: 60_000,
  },
});
