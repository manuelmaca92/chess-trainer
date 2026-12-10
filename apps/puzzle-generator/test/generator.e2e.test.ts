import { ChessJsPositionFactory, PgnGameParser } from '@chess-trainer/adapters';
import {
  DEFAULT_GENERATOR_SETTINGS,
  createPuzzleGenerator,
  type ChessEngine,
  type GameRecord,
  type GameSource,
  type GeneratorSettings,
  type Puzzle,
} from '@chess-trainer/core';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createStockfishEngine } from '../src/composition/createStockfishEngine';

/** Trampa de la apertura italiana: 3...Cf6?? permite el mate del pastor. */
const SCHOLARS_MATE = '1. e4 e5 2. Bc4 Nc6 3. Qh5 Nf6 4. Qxf7# 1-0';
/**
 * Trampa Blackburne-Shilling. 5.Cxf7? no permite un mate forzado (con 6.Cxh8 las blancas lo evitan),
 * pero 7.Ae2?? sí: 7...Cf3#. El generador debe distinguir ambos casos.
 */
const BLACKBURNE_SHILLING = '1. e4 e5 2. Nf3 Nc6 3. Bc4 Nd4 4. Nxe5 Qg5 5. Nxf7 Qxg2 6. Rf1 Qxe4+ 7. Be2 Nf3# 0-1';

/** Con un hilo, el motor es determinista y la prueba no depende de la velocidad del equipo. */
const SETTINGS: GeneratorSettings = { ...DEFAULT_GENERATOR_SETTINGS, scan: { ...DEFAULT_GENERATOR_SETTINGS.scan, skipFirstPlies: 0 } };

function sourceOf(...pgns: string[]): GameSource {
  const parser = new PgnGameParser();
  return {
    async *games(): AsyncIterable<GameRecord> {
      for (const pgn of pgns) {
        await Promise.resolve();
        yield parser.parse(pgn);
      }
    },
  };
}

describe('generador con Stockfish real', () => {
  let engine: ChessEngine;

  beforeAll(async () => {
    engine = await createStockfishEngine({ choice: { kind: 'bundled', flavor: 'lite-single' }, threads: 1, hashMb: 32 });
  });

  afterAll(async () => {
    await engine.dispose();
  });

  it('convierte errores de partidas reales en puzzles de mate', async () => {
    const puzzles: Puzzle[] = [];

    const summary = await createPuzzleGenerator(engine, new ChessJsPositionFactory(), SETTINGS).execute({
      source: sourceOf(SCHOLARS_MATE, BLACKBURNE_SHILLING),
      sink: { save: (puzzle) => Promise.resolve(void puzzles.push(puzzle)) },
      limits: { maxPuzzlesPerGame: 2 },
    });

    expect(summary.gamesFailed).toBe(0);
    const scholars = puzzles.find((puzzle) => puzzle.moves[0] === 'g8f6');
    expect(scholars).toMatchObject({ moves: ['g8f6', 'h5f7'] });
    expect(scholars?.themes).toEqual(expect.arrayContaining(['mate', 'mateIn1', 'oneMove', 'opening']));

    const blackburne = puzzles.find((puzzle) => puzzle.moves[0] === 'c4e2');
    expect(blackburne).toMatchObject({ moves: ['c4e2', 'd4f3'] });
    expect(blackburne?.themes).toEqual(expect.arrayContaining(['mate', 'mateIn1']));
    expect(puzzles.some((puzzle) => puzzle.moves[0] === 'e5f7')).toBe(false);
  });
});
