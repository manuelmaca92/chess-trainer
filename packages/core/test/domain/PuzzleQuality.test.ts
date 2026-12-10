import { describe, expect, it } from 'vitest';
import {
  ConvertsAdvantageSpecification,
  HeuristicDifficultyEstimator,
  NotTrivialRecaptureSpecification,
  createDefaultThemeDetector,
  createStableId,
  toUciMove,
  type PuzzleDraft,
  type PuzzleKind,
} from '../../src/index';
import { ScriptedBoard } from '../support/ScriptedBoard';

const EQUAL_MATERIAL = { white: { rook: 2, pawn: 6 }, black: { rook: 2, pawn: 6 } };

interface DraftOptions {
  readonly kind: PuzzleKind;
  readonly mistake: string;
  readonly solution: readonly string[];
  readonly ply: number;
  readonly finalWinChances: number;
  readonly stableDepth: number;
}

const DEFAULT_DRAFT: DraftOptions = {
  kind: 'advantage',
  mistake: 'e7e5',
  solution: ['d1h5'],
  ply: 30,
  finalWinChances: 0.6,
  stableDepth: 4,
};

/** Arma un borrador sobre un tablero guionizado; las posiciones se nombran por el camino de jugadas. */
function draftOn(board: ScriptedBoard, overrides: Partial<DraftOptions> = {}): PuzzleDraft {
  const options = { ...DEFAULT_DRAFT, ...overrides };
  const before = board.fromFen('antes');
  const mistake = toUciMove(options.mistake);
  const after = before.play(mistake);
  const moves = options.solution.map(toUciMove);
  const positions = [after];
  for (const move of moves) positions.push(positions[positions.length - 1]!.play(move));
  return {
    candidate: { game: { id: 'g', initialFen: 'antes', moves: [], headers: {} }, ply: options.ply, mistake, positionBefore: before, positionAfter: after },
    solution: {
      kind: options.kind,
      moves,
      positions,
      settledPosition: positions[positions.length - 1]!,
      finalWinChances: options.finalWinChances,
      firstMoveStableFromDepth: options.stableDepth,
    },
  };
}

describe('Temas', () => {
  const detector = createDefaultThemeDetector();

  it('etiqueta un mate en dos de medio juego', () => {
    const board = new ScriptedBoard('antes', 'black').define('antes e7e5', {
      material: { white: { queen: 1, rook: 2, bishop: 2, knight: 2 }, black: { queen: 1, rook: 2, bishop: 2, knight: 2 } },
      moves: { d1h5: { givesCheck: true } },
    });

    const themes = detector.detect(draftOn(board, { kind: 'mate', solution: ['d1h5', 'g7g6', 'h5f7'] }));

    expect(themes).toEqual(['mate', 'mateIn2', 'short', 'middlegame']);
  });

  it('marca jugada tranquila, ventaja aplastante y final', () => {
    const board = new ScriptedBoard('antes', 'black').define('antes e7e5', { material: EQUAL_MATERIAL });

    const themes = detector.detect(draftOn(board, { finalWinChances: 0.9 }));

    expect(themes).toEqual(['crushing', 'oneMove', 'quietMove', 'endgame']);
  });

  it('reconoce un sacrificio: se entrega material antes de ganar', () => {
    const board = new ScriptedBoard('antes', 'black')
      .define('antes e7e5', { material: EQUAL_MATERIAL })
      .define('antes e7e5 d1h5 g6h5', { material: { white: { rook: 1, pawn: 6 }, black: { rook: 2, pawn: 6 } } })
      .define('antes e7e5 d1h5 g6h5 a1a8', { material: { white: { rook: 1, pawn: 6 }, black: { rook: 0, pawn: 6 } } });

    const themes = detector.detect(draftOn(board, { solution: ['d1h5', 'g6h5', 'a1a8'] }));

    expect(themes).toContain('sacrifice');
  });

  it('marca la apertura según el momento de la partida', () => {
    expect(detector.detect(draftOn(new ScriptedBoard('antes', 'black'), { ply: 8 }))).toContain('opening');
  });
});

describe('Reglas de calidad', () => {
  it('un puzzle de ventaja debe ganar material', () => {
    const specification = new ConvertsAdvantageSpecification(2);
    const winsRook = new ScriptedBoard('antes', 'black')
      .define('antes e7e5', { material: EQUAL_MATERIAL })
      .define('antes e7e5 d1h5', { material: { white: { rook: 2, pawn: 6 }, black: { rook: 1, pawn: 6 } } });
    const winsNothing = new ScriptedBoard('antes', 'black')
      .define('antes e7e5', { material: EQUAL_MATERIAL })
      .define('antes e7e5 d1h5', { material: EQUAL_MATERIAL });

    expect(specification.isSatisfiedBy(draftOn(winsRook))).toBe(true);
    expect(specification.isSatisfiedBy(draftOn(winsNothing))).toBe(false);
    expect(specification.isSatisfiedBy(draftOn(winsNothing, { kind: 'mate' }))).toBe(true);
  });

  it('descarta las recapturas triviales de una jugada', () => {
    const specification = new NotTrivialRecaptureSpecification();
    const board = new ScriptedBoard('antes', 'black').define('antes', { moves: { d8d4: { captured: 'knight' } } });

    expect(specification.isSatisfiedBy(draftOn(board, { mistake: 'd8d4', solution: ['c3d4'] }))).toBe(false);
    expect(specification.isSatisfiedBy(draftOn(board, { mistake: 'd8d4', solution: ['c3e4'] }))).toBe(true);
  });
});

describe('HeuristicDifficultyEstimator', () => {
  const estimator = new HeuristicDifficultyEstimator();
  const board = new ScriptedBoard('antes', 'black');

  it('las soluciones más largas y difíciles de ver valen más', () => {
    const easy = estimator.estimate(draftOn(board, { stableDepth: 2 }), []);
    const hard = estimator.estimate(draftOn(board, { stableDepth: 14, solution: ['d1h5', 'g7g6', 'h5f7'] }), ['quietMove']);

    expect(easy).toBe(760);
    expect(hard).toBeGreaterThan(easy + 500);
  });

  it('se mantiene dentro de los límites', () => {
    expect(estimator.estimate(draftOn(board, { stableDepth: 200 }), [])).toBe(2800);
  });
});

describe('createStableId', () => {
  it('es determinista y distingue textos distintos', () => {
    expect(createStableId('a|e2e4')).toBe(createStableId('a|e2e4'));
    expect(createStableId('a|e2e4')).not.toBe(createStableId('a|e2e3'));
    expect(createStableId('x')).toMatch(/^[0-9a-z]{14}$/);
  });
});
