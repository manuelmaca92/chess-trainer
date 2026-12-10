import { createReadStream } from 'node:fs';
import { Decompress } from 'fzstd';

const CHUNK_BYTES = 1 << 20;

/**
 * Las líneas de un archivo de texto, sin cargarlo entero en memoria. Si termina en .zst se
 * descomprime al vuelo (Zstandard, el formato de las bases de Lichess) sin herramientas externas.
 */
export async function* readTextLines(path: string): AsyncGenerator<string> {
  const decoder = new TextDecoder();
  let pending = '';
  for await (const bytes of fileBytes(path)) {
    const lines = (pending + decoder.decode(bytes, { stream: true })).split('\n');
    pending = lines.pop() ?? '';
    yield* lines;
  }
  pending += decoder.decode();
  if (pending !== '') yield pending;
}

async function* fileBytes(path: string): AsyncGenerator<Uint8Array> {
  const stream = createReadStream(path, { highWaterMark: CHUNK_BYTES });
  if (!path.toLowerCase().endsWith('.zst')) {
    for await (const chunk of stream) yield chunk as Uint8Array;
    return;
  }
  const decompressed: Uint8Array[] = [];
  const decompressor = new Decompress((chunk) => {
    decompressed.push(chunk);
  });
  for await (const chunk of stream) {
    decompressor.push(chunk as Uint8Array);
    yield* decompressed.splice(0);
  }
  decompressor.push(new Uint8Array(0), true);
  yield* decompressed.splice(0);
}
