import { describe, expect, it } from 'vitest';
import {
  LineDrill,
  OpeningAnalysis,
  RepertoireBook,
  STANDARD_START_FEN,
  catalogPositions,
  enrichRepertoire,
  lineInsightOf,
  positionKey,
  toUciMove,
  type AnalyzedPosition,
  type BookLine,
  type Color,
  type Repertoire,
} from '../../src/index';
import { MoveSetBoard, line } from '../support/MoveSetBoard';

const board = new MoveSetBoard();

function positionAfter(moves: string) {
  let position = board.fromFen(MoveSetBoard.START);
  for (const move of moves === '' ? [] : line(moves)) position = position.play(move);
  return position;
}

/** Lo que "dijo el motor" de la posición tras `moves`: su evaluación desde quien mueve y su mejor línea. */
function analyzed(moves: string, cp: number, best: string, book = ''): AnalyzedPosition {
  return {
    key: positionKey(positionAfter(moves).fen),
    score: { cp },
    line: best === '' ? [] : line(best),
    bookMoves: book === '' ? [] : line(book),
  };
}

/** 1.e4 e5 2.Nf3 y las respuestas del negro: 2…f6 es un error grave y 1…g5, un error. */
const ANALYSIS = OpeningAnalysis.of([
  analyzed('', 30, 'e2e4'),
  analyzed('e2e4', -30, 'e7e5', 'e7e5 g7g5'),
  analyzed('e2e4 e7e5', 30, 'g1f3'),
  analyzed('e2e4 e7e5 g1f3', -30, 'b8c6', 'b8c6 f7f6 d7d6'),
  analyzed('e2e4 e7e5 g1f3 f7f6', 250, 'f3e5 f6e5 d1h5 e8e7 h5e5 g7g6'),
  analyzed('e2e4 e7e5 g1f3 d7d6', 60, 'd2d4 e5d4'),
  analyzed('e2e4 g7g5', 200, 'd2d4 f8g7 h2h4'),
]);

function repertoire(lines: readonly string[], color: Color = 'white'): Repertoire {
  return { id: 'r1', name: 'Prueba', color, startFen: MoveSetBoard.START, lines: lines.map(line), createdAt: '' };
}

function enrichedLines(lines: readonly string[], color: Color = 'white'): string[] {
  return enrichRepertoire(repertoire(lines, color), ANALYSIS, board).lines.map((moves) => moves.join(' '));
}

function compiledLine(moves: string): BookLine {
  const compiled = RepertoireBook.compile(repertoire([moves]), board).lines[0];
  if (compiled === undefined) throw new Error('La línea de prueba no tiene jugadas tuyas');
  return compiled;
}

describe('catalogPositions', () => {
  it('reúne cada posición una sola vez, con las jugadas que las líneas hacen desde ella, y también las finales', () => {
    const lines = [line('e2e4 e7e5 g1f3'), line('e2e4 c7c5'), line('g1f3 e7e5 e2e4')];

    const found = catalogPositions(lines, board);

    const start = positionKey(board.fromFen(STANDARD_START_FEN).fen);
    expect(found.find((position) => position.key === start)?.bookMoves).toEqual(['e2e4', 'g1f3']);
    // Uno y Tres terminan en la misma posición por transposición: cuenta una vez.
    expect(found.filter((position) => position.bookMoves.length === 0)).toHaveLength(2);
    expect(found).toHaveLength(7);
  });
});

describe('OpeningAnalysis', () => {
  it('califica una jugada comparando la evaluación antes y después, como Lichess', () => {
    const before = positionAfter('e2e4 e7e5 g1f3');

    expect(ANALYSIS.judge(before, toUciMove('f7f6'), before.play(toUciMove('f7f6')))).toBe('blunder');
    expect(ANALYSIS.judge(before, toUciMove('d7d6'), before.play(toUciMove('d7d6')))).toBe('good');
  });

  it('sin la posición de después, solo sabe que la jugada del motor es buena', () => {
    const before = positionAfter('e2e4 e7e5 g1f3');

    expect(ANALYSIS.judge(before, toUciMove('b8c6'), before.play(toUciMove('b8c6')))).toBe('good');
    expect(ANALYSIS.judge(before, toUciMove('a7a6'), before.play(toUciMove('a7a6')))).toBeUndefined();
  });
});

describe('enrichRepertoire', () => {
  it('a una línea que termina en un error del rival le añade cómo castigarlo: tres jugadas tuyas', () => {
    expect(enrichedLines(['e2e4 e7e5 g1f3 f7f6'])[0]).toBe('e2e4 e7e5 g1f3 f7f6 f3e5 f6e5 d1h5 e8e7 h5e5');
  });

  it('a una línea que termina en una jugada normal del rival solo le añade tu respuesta', () => {
    expect(enrichedLines(['e2e4 e7e5 g1f3 d7d6'])[0]).toBe('e2e4 e7e5 g1f3 d7d6 d2d4');
  });

  it('añade al final líneas para castigar los errores del catálogo que el repertorio no cubre', () => {
    const lines = enrichedLines(['e2e4 e7e5 g1f3 b8c6 f1c4']);

    expect(lines).toEqual(['e2e4 e7e5 g1f3 b8c6 f1c4', 'e2e4 g7g5 d2d4 f8g7 h2h4', 'e2e4 e7e5 g1f3 f7f6 f3e5 f6e5 d1h5 e8e7 h5e5']);
  });

  it('respeta tu jugada si ya respondes a esa posición en otra línea', () => {
    const lines = enrichedLines(['e2e4 e7e5 g1f3 d7d6 f1c4', 'e2e4 e7e5 g1f3 d7d6']);

    expect(lines[1]).toBe('e2e4 e7e5 g1f3 d7d6');
  });

  it('no castiga lo que el rival juega antes de tu primera jugada: eso es otra apertura', () => {
    const lines = enrichedLines(['e2e4 e7e5'], 'black');

    expect(lines).toEqual(['e2e4 e7e5']);
  });

  it('sin análisis, el repertorio queda igual', () => {
    const original = repertoire(['e2e4 e7e5 g1f3 f7f6']);

    expect(enrichRepertoire(original, OpeningAnalysis.empty(), board)).toBe(original);
  });

  it('con una jugada ilegal no completa nada: al compilar se explica qué línea falla', () => {
    const original = repertoire(['e2e4 e7e5 g1f3 f7f6']);

    expect(enrichRepertoire(original, ANALYSIS, new MoveSetBoard(new Set(['g1f3'])))).toBe(original);
  });
});

describe('lineInsightOf', () => {
  it('evalúa cada posición desde las blancas; las que siguen la línea del motor toman su evaluación', () => {
    const insight = lineInsightOf(compiledLine('e2e4 e7e5 g1f3 f7f6 f3e5 f6e5 d1h5'), ANALYSIS);

    expect(insight.whiteScores).toEqual([{ cp: 30 }, { cp: 30 }, { cp: 30 }, { cp: 30 }, { cp: 250 }, { cp: 250 }, { cp: 250 }, { cp: 250 }]);
    expect(insight.judgements).toEqual(['good', 'good', 'good', 'blunder', 'good', 'good', 'good']);
  });

  it('lo que no está analizado ni sigue la línea del motor queda sin evaluar', () => {
    const insight = lineInsightOf(compiledLine('e2e4 e7e5 g1f3 b8c6 f1c4'), ANALYSIS);

    expect(insight.whiteScores.slice(-2)).toEqual([{ cp: 30 }, undefined]);
    expect(insight.judgements.slice(-2)).toEqual(['good', undefined]);
  });
});

describe('LineDrill.testsMemory', () => {
  const drillLine = compiledLine('e2e4 e7e5 g1f3');

  it('aprender con flechas no es preguntar de memoria', () => {
    expect(LineDrill.start(drillLine, () => 'learn').testsMemory).toBe(false);
    expect(LineDrill.start(drillLine, () => 'known').testsMemory).toBe(false);
  });

  it('un repaso, un examen o el repaso inmediato sí', () => {
    expect(LineDrill.start(drillLine, (key) => (key === drillLine.plies[2]?.key ? 'review' : 'learn')).testsMemory).toBe(true);
    expect(LineDrill.start(drillLine, () => 'check').testsMemory).toBe(true);
    expect(LineDrill.start(drillLine, () => 'learn').recall().testsMemory).toBe(true);
  });
});
