import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { readTextLines } from '../../src/node/index';

const ZSTD_MAGIC = [0x28, 0xb5, 0x2f, 0xfd];
/** Un solo segmento, sin checksum, tamaño del contenido en 1 byte. */
const SINGLE_SEGMENT_DESCRIPTOR = 0x20;

/** Un frame Zstandard válido con un único bloque sin comprimir (alcanza para probar el formato). */
function rawZstdFrame(bytes: Uint8Array): Uint8Array {
  const blockHeader = (bytes.length << 3) | 1;
  const header = [...ZSTD_MAGIC, SINGLE_SEGMENT_DESCRIPTOR, bytes.length, blockHeader & 0xff, (blockHeader >> 8) & 0xff, blockHeader >> 16];
  return Uint8Array.from([...header, ...bytes]);
}

async function collect(path: string): Promise<string[]> {
  const lines: string[] = [];
  for await (const line of readTextLines(path)) lines.push(line);
  return lines;
}

describe('readTextLines', () => {
  let directory: string;

  beforeEach(async () => {
    directory = await mkdtemp(join(tmpdir(), 'lines-'));
  });

  afterEach(async () => {
    await rm(directory, { recursive: true, force: true });
  });

  it('lee un archivo de texto línea a línea, aunque no termine en salto de línea', async () => {
    const path = join(directory, 'puzzles.csv');
    await writeFile(path, 'cabecera\nuno\ndos');

    expect(await collect(path)).toEqual(['cabecera', 'uno', 'dos']);
  });

  it('descomprime al vuelo los .zst, con frames que cortan líneas y caracteres por la mitad', async () => {
    const text = new TextEncoder().encode('PuzzleId,Themes\nañ1,mate\nñ2,fork\n');
    const cut = text.indexOf(0xb1); // segundo byte de "ñ": el corte cae dentro del carácter
    const path = join(directory, 'puzzles.csv.zst');
    await writeFile(path, Uint8Array.from([...rawZstdFrame(text.subarray(0, cut)), ...rawZstdFrame(text.subarray(cut))]));

    expect(await collect(path)).toEqual(['PuzzleId,Themes', 'añ1,mate', 'ñ2,fork']);
  });
});
