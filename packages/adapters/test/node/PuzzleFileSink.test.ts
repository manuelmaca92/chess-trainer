import { toUciMove, type Puzzle } from '@chess-trainer/core';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { PuzzleFileSink } from '../../src/node/index';

function puzzle(id: string): Puzzle {
  return {
    id,
    fen: '8/8/8/8/8/8/8/K6k w - - 0 1',
    moves: [toUciMove('a1a2'), toUciMove('h1h2')],
    rating: 1200,
    themes: ['oneMove'],
    source: { gameId: 'g', ply: 3 },
  };
}

describe('PuzzleFileSink', () => {
  let directory: string;

  beforeEach(async () => {
    directory = await mkdtemp(join(tmpdir(), 'puzzles-'));
  });

  afterEach(async () => {
    await rm(directory, { recursive: true, force: true });
  });

  it('escribe un arreglo JSON válido, creando la carpeta si no existe', async () => {
    const path = join(directory, 'salida', 'puzzles.json');
    const sink = await PuzzleFileSink.open(path);
    await sink.save(puzzle('a'));
    await sink.save(puzzle('b'));
    await sink.close();

    const saved = JSON.parse(await readFile(path, 'utf8')) as Puzzle[];
    expect(saved.map((item) => item.id)).toEqual(['a', 'b']);
  });

  it('un archivo sin puzzles sigue siendo JSON válido', async () => {
    const path = join(directory, 'vacio.json');
    const sink = await PuzzleFileSink.open(path);
    await sink.close();

    expect(JSON.parse(await readFile(path, 'utf8'))).toEqual([]);
  });

  it('con extensión .jsonl escribe un puzzle por línea', async () => {
    const path = join(directory, 'puzzles.jsonl');
    const sink = await PuzzleFileSink.open(path);
    await sink.save(puzzle('a'));
    await sink.save(puzzle('b'));
    await sink.close();

    const lines = (await readFile(path, 'utf8')).trim().split('\n');
    expect(lines.map((line) => (JSON.parse(line) as Puzzle).id)).toEqual(['a', 'b']);
  });
});
