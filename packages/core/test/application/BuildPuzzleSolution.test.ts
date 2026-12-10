import { describe, expect, it } from 'vitest';
import {
  BuildPuzzleSolution,
  DEFAULT_GENERATOR_SETTINGS,
  DecisiveAdvantagePolicy,
  ForcedMatePolicy,
  type SolveSettings,
} from '../../src/index';
import { ScriptedBoard } from '../support/ScriptedBoard';
import { ScriptedEngine, cp, line, mate } from '../support/ScriptedEngine';

const SETTINGS: SolveSettings = DEFAULT_GENERATOR_SETTINGS.solve;

function createSolver(engine: ScriptedEngine, settings: SolveSettings = SETTINGS): BuildPuzzleSolution {
  return new BuildPuzzleSolution(engine, settings, {
    mate: new ForcedMatePolicy(),
    advantage: new DecisiveAdvantagePolicy(settings.minWinChances, settings.minGapToRunnerUp),
  });
}

describe('BuildPuzzleSolution', () => {
  it('construye un mate en dos con la mejor defensa del rival', async () => {
    const board = new ScriptedBoard().define('inicio d1h5 g7g6 h5f7', { checkmate: true });
    const engine = new ScriptedEngine()
      .respond('inicio', [line('d1h5 g7g6 h5f7', mate(2)), line('d1f3', cp(80))], 7)
      .respond('inicio d1h5', [line('g7g6', mate(-1))])
      .respond('inicio d1h5 g7g6', [line('h5f7', mate(1)), line('h5h7', cp(300))]);

    const result = await createSolver(engine).execute(board.root());

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.kind).toBe('mate');
    expect(result.value.moves).toEqual(['d1h5', 'g7g6', 'h5f7']);
    expect(result.value.firstMoveStableFromDepth).toBe(7);
    expect(result.value.settledPosition.fen).toBe('inicio d1h5 g7g6 h5f7');
  });

  it('descarta un mate con dos caminos', async () => {
    const engine = new ScriptedEngine().respond('inicio', [line('d1h5', mate(2)), line('d1f3', mate(2))]);

    const result = await createSolver(engine).execute(new ScriptedBoard().root());

    expect(result).toEqual({ ok: false, error: 'ambiguous-mate' });
  });

  it('termina un puzzle de ventaja cuando la siguiente jugada deja de ser única', async () => {
    const engine = new ScriptedEngine()
      .respond('inicio', [line('c3d5', cp(500)), line('a2a3', cp(0))])
      .respond('inicio c3d5', [line('e7d5', cp(-480))])
      .respond('inicio c3d5 e7d5', [line('e4d5', cp(470)), line('d1d5', cp(460))]);

    const result = await createSolver(engine).execute(new ScriptedBoard().root());

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.kind).toBe('advantage');
    expect(result.value.moves).toEqual(['c3d5']);
    // El material se cuenta después de la mejor respuesta rival, aunque no forme parte del puzzle.
    expect(result.value.settledPosition.fen).toBe('inicio c3d5 e7d5');
  });

  it('descarta la posición si el análisis profundo no confirma la ventaja', async () => {
    const engine = new ScriptedEngine().respond('inicio', [line('c3d5', cp(60)), line('a2a3', cp(40))]);

    const result = await createSolver(engine).execute(new ScriptedBoard().root());

    expect(result).toEqual({ ok: false, error: 'not-winning-on-deep-check' });
  });

  it('descarta un puzzle de ventaja cuya primera jugada no es única', async () => {
    const engine = new ScriptedEngine().respond('inicio', [line('c3d5', cp(500)), line('c3b5', cp(480))]);

    const result = await createSolver(engine).execute(new ScriptedBoard().root());

    expect(result).toEqual({ ok: false, error: 'no-unique-first-move' });
  });

  it('no supera el máximo de jugadas de quien resuelve', async () => {
    const engine = new ScriptedEngine()
      .respond('inicio', [line('c3d5', cp(500)), line('a2a3', cp(0))])
      .respond('inicio c3d5', [line('e7d5', cp(-500))])
      .respond('inicio c3d5 e7d5', [line('e4d5', cp(500)), line('a2a3', cp(0))]);

    const result = await createSolver(engine, { ...SETTINGS, maxSolverMoves: 1 }).execute(new ScriptedBoard().root());

    expect(result.ok && result.value.moves).toEqual(['c3d5']);
    expect(engine.requests.map((request) => request.fen)).not.toContain('inicio c3d5 e7d5');
  });

  it('pide dos variantes en los turnos de quien resuelve y una en los del rival', async () => {
    const board = new ScriptedBoard().define('inicio d1h5 g7g6 h5f7', { checkmate: true });
    const engine = new ScriptedEngine()
      .respond('inicio', [line('d1h5', mate(2)), line('d1f3', cp(80))])
      .respond('inicio d1h5', [line('g7g6', mate(-1))])
      .respond('inicio d1h5 g7g6', [line('h5f7', mate(1))]);

    await createSolver(engine).execute(board.root());

    expect(engine.requests.map((request) => request.multiPv)).toEqual([2, 1, 2]);
  });
});
