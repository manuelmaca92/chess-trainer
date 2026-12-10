import { createHash } from 'node:crypto';
import { readdir, readFile, writeFile } from 'node:fs/promises';
import { join, relative, sep } from 'node:path';
import type { Plugin } from 'vite';

const SERVICE_WORKER_FILE = 'sw.js';
const CACHE_PREFIX = 'chess-trainer-';

/**
 * Plugin de Vite que genera un service worker con todos los archivos de la compilación, para que
 * la app funcione sin conexión. La caché lleva un hash del contenido: al publicar una versión
 * nueva, el navegador descarga los archivos nuevos y borra la caché anterior.
 */
export function offlineServiceWorker(): Plugin {
  let outputDirectory = '';
  return {
    name: 'offline-service-worker',
    apply: 'build',
    configResolved(config) {
      outputDirectory = join(config.root, config.build.outDir);
    },
    async closeBundle() {
      const files = (await listFiles(outputDirectory)).filter((file) => file !== SERVICE_WORKER_FILE);
      const version = await contentHash(outputDirectory, files);
      const urls = ['./', ...files.map((file) => `./${file}`)];
      await writeFile(join(outputDirectory, SERVICE_WORKER_FILE), serviceWorkerSource(version, urls));
    },
  };
}

async function listFiles(directory: string): Promise<string[]> {
  const entries = await readdir(directory, { recursive: true, withFileTypes: true });
  return entries
    .filter((entry) => entry.isFile())
    .map((entry) => relative(directory, join(entry.parentPath, entry.name)).split(sep).join('/'))
    .sort();
}

async function contentHash(directory: string, files: readonly string[]): Promise<string> {
  const hash = createHash('sha256');
  for (const file of files) {
    hash.update(file);
    hash.update(await readFile(join(directory, file)));
  }
  return hash.digest('hex').slice(0, 12);
}

/**
 * Estrategia "primero la caché": todo se precarga al instalar, así que sin conexión no falta nada.
 * `ignoreVary` es necesario: Vite marca los scripts con `crossorigin`, esas peticiones llevan la
 * cabecera Origin y, si el servidor respondió con "Vary: Origin", no coincidirían con lo guardado.
 */
function serviceWorkerSource(version: string, urls: readonly string[]): string {
  return `// Generado por build/offlineServiceWorker.ts al compilar: no editar a mano.
const CACHE = '${CACHE_PREFIX}${version}';
const PRECACHE = ${JSON.stringify(urls)};

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(PRECACHE)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => keys.filter((key) => key.startsWith('${CACHE_PREFIX}') && key !== CACHE))
      .then((old) => Promise.all(old.map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  event.respondWith(
    caches.match(event.request, { ignoreSearch: true, ignoreVary: true }).then((cached) => cached ?? fetch(event.request)),
  );
});
`;
}
