import { describe, expect, it } from 'vitest';
import { InvalidPuzzleError, PuzzleFinishedError, PuzzleRun, toUciMove, type Puzzle } from '../../src/index';
import { ScriptedBoard } from '../support/ScriptedBoard';

const move = toUciMove;

/** Mate del pastor con negras moviendo primero: tras el error e7e5, las blancas resuelven. */
function mateInTwo(): Puzzle {
  return {
    id: 'p1',
    fen: 'inicio',
    moves: ['e7e5', 'd1h5', 'g7g6', 'h5f7'].map(move),
    rating: 1200,
    themes: ['mate', 'mateIn2'],
    source: { gameId: 'g', ply: 5 },
  };
}

function startRun(board = new ScriptedBoard('inicio', 'black')): PuzzleRun {
  return PuzzleRun.start(mateInTwo(), board);
}

describe('PuzzleRun', () => {
  it('plantea el puzzle tras el error del rival', () => {
    const run = startRun();

    expect(run.setupMove).toBe('e7e5');
    expect(run.solverColor).toBe('white');
    expect(run.position.fen).toBe('inicio e7e5');
  });

  it('cada jugada correcta trae la respuesta del rival, hasta resolverlo', () => {
    const run = startRun();

    expect(run.play(move('d1h5'))).toEqual({ kind: 'correct', reply: 'g7g6' });
    expect(run.position.fen).toBe('inicio e7e5 d1h5 g7g6');
    expect(run.play(move('h5f7'))).toEqual({ kind: 'solved' });
    expect(run.status).toBe('solved');
  });

  it('una jugada distinta de la solución lo da por fallado y no mueve el tablero', () => {
    const run = startRun();

    expect(run.play(move('f1c4'))).toEqual({ kind: 'failed', expected: 'd1h5' });
    expect(run.status).toBe('failed');
    expect(run.position.fen).toBe('inicio e7e5');
  });

  it('acepta cualquier jugada que dé mate', () => {
    const board = new ScriptedBoard('inicio', 'black').define('inicio e7e5 d1h5 g7g6 h5e5', { checkmate: true });
    const run = startRun(board);
    run.play(move('d1h5'));

    expect(run.play(move('h5e5'))).toEqual({ kind: 'solved' });
  });

  it('mostrar la solución devuelve lo que falta y cuenta como fallo', () => {
    const run = startRun();
    run.play(move('d1h5'));

    expect(run.revealSolution()).toEqual(['h5f7']);
    expect(run.status).toBe('failed');
  });

  it('no admite jugadas después de terminar', () => {
    const run = startRun();
    run.play(move('a2a3'));

    expect(() => run.play(move('d1h5'))).toThrow(PuzzleFinishedError);
  });

  it('rechaza puzzles sin una solución bien formada', () => {
    const broken = { ...mateInTwo(), moves: [move('e7e5'), move('d1h5'), move('g7g6')] };

    expect(() => PuzzleRun.start(broken, new ScriptedBoard())).toThrow(InvalidPuzzleError);
  });
});
