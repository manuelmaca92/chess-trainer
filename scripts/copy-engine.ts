import { copyFile, mkdir } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';

/**
 * Copia Stockfish "lite single-threaded" (el pensado para celulares) a la carpeta indicada,
 * normalmente public/engine de cada app: `tsx ../../scripts/copy-engine.ts public/engine`.
 * Se renombra sin la versión para que la app no cambie al actualizar el paquete; el .js
 * busca su .wasm con su mismo nombre, por eso ambos se renombran igual.
 */
interface StockfishPackage {
  findEngine(flavor: string): string;
}

const [target] = process.argv.slice(2);
if (target === undefined) {
  console.error('Uso: tsx scripts/copy-engine.ts <carpeta destino>');
  process.exit(1);
}

const require = createRequire(import.meta.url);
const engineScript = (require('stockfish') as StockfishPackage).findEngine('lite-single');
const licenseFile = join(dirname(require.resolve('stockfish/package.json')), 'Copying.txt');
const targetDirectory = resolve(target);

await mkdir(targetDirectory, { recursive: true });
await copyFile(engineScript, join(targetDirectory, 'stockfish-lite-single.js'));
await copyFile(engineScript.replace(/\.js$/, '.wasm'), join(targetDirectory, 'stockfish-lite-single.wasm'));
await copyFile(licenseFile, join(targetDirectory, 'COPYING.txt'));

console.log(`Motor copiado a ${targetDirectory}`);
