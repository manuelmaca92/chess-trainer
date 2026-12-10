import { describe, expect, it } from 'vitest';
import {
  DrillStepError,
  IntervalLadderScheduler,
  InvalidRepertoireError,
  LineDrill,
  RepertoireBook,
  drillModeOf,
  positionKey,
  summarizeRepertoire,
  toUciMove,
  type BookLine,
  type Color,
  type DrillMode,
  type Repertoire,
  type ReviewSchedule,
} from '../../src/index';
import { MoveSetBoard, line } from '../support/MoveSetBoard';

const board = new MoveSetBoard();
const NOW = new Date('2026-12-10T12:00:00.000Z');
const HOUR = 3_600_000;

function repertoire(lines: readonly string[], color: Color = 'white'): Repertoire {
  return { id: 'r1', name: 'Prueba', color, startFen: MoveSetBoard.START, lines: lines.map(line), createdAt: NOW.toISOString() };
}

function firstLine(lines: readonly string[], color: Color = 'white'): BookLine {
  const compiled = RepertoireBook.compile(repertoire(lines, color), board).lines[0];
  if (compiled === undefined) throw new Error('El repertorio de prueba no tiene líneas');
  return compiled;
}

function scheduleDueIn(hours: number): ReviewSchedule {
  return { step: 1, dueAt: new Date(NOW.getTime() + hours * HOUR).toISOString(), introducedAt: '2026-12-01T00:00:00.000Z', reviews: 1, lapses: 0 };
}

describe('positionKey', () => {
  it('ignora los contadores de jugadas del FEN', () => {
    expect(positionKey('8/8/8/8/8/8/8/8 w - - 12 40')).toBe(positionKey('8/8/8/8/8/8/8/8 w - - 0 1'));
  });
});

describe('RepertoireBook', () => {
  it('crea una tarjeta por cada posición en la que juegas tú', () => {
    const book = RepertoireBook.compile(repertoire(['d2d4 d7d5 c1f4 g8f6 e2e3', 'd2d4 g8f6 c1f4 g7g6 e2e3']), board);

    expect(book.lines).toHaveLength(2);
    expect(book.cards.size).toBe(5);
    expect(book.conflicts).toEqual([]);
  });

  it('una transposición comparte la tarjeta aunque el orden de jugadas sea otro', () => {
    const book = RepertoireBook.compile(
      repertoire(['d2d4 g8f6 g1f3 d7d5 c2c4 e7e6', 'g1f3 d7d5 d2d4 g8f6 c2c4 e7e6'], 'black'),
      board,
    );

    expect(book.lines).toHaveLength(2);
    expect(book.cards.size).toBe(5);
  });

  it('si dos líneas piden jugadas tuyas distintas en la misma posición, conserva la primera', () => {
    const book = RepertoireBook.compile(repertoire(['d2d4 d7d5 c1f4', 'd2d4 d7d5 c2c4 e7e6 b1c3']), board);

    expect(book.conflicts).toEqual([{ key: expect.any(String) as string, kept: 'c1f4', ignored: 'c2c4' }]);
    expect(book.lines.map((compiled) => compiled.plies.map((ply) => ply.move).join(' '))).toEqual(['d2d4 d7d5 c1f4']);
  });

  it('quita las jugadas del rival al final de una línea y las líneas repetidas', () => {
    const book = RepertoireBook.compile(repertoire(['d2d4 d7d5 c1f4 g8f6', 'd2d4 d7d5 c1f4']), board);

    expect(book.lines).toHaveLength(1);
    expect(book.lines[0]?.plies.map((ply) => ply.move)).toEqual(['d2d4', 'd7d5', 'c1f4']);
  });

  it('una línea que continúa otra ya incluida la reemplaza, sin cambiar su lugar', () => {
    const book = RepertoireBook.compile(repertoire(['d2d4 d7d5 c1f4', 'd2d4 g8f6 c2c4', 'd2d4 d7d5 c1f4 g8f6 e2e3']), board);

    expect(book.lines.map((compiled) => compiled.plies.map((ply) => ply.move).join(' '))).toEqual([
      'd2d4 d7d5 c1f4 g8f6 e2e3',
      'd2d4 g8f6 c2c4',
    ]);
    expect(book.lines.map((compiled) => compiled.index)).toEqual([0, 1]);
  });

  it('explica en qué línea hay una jugada ilegal', () => {
    const illegal = new MoveSetBoard(new Set(['h7h8']));

    expect(() => RepertoireBook.compile(repertoire(['d2d4 d7d5', 'd2d4 h7h8 g1f3']), illegal)).toThrow(InvalidRepertoireError);
    expect(() => RepertoireBook.compile(repertoire(['d2d4 d7d5', 'd2d4 h7h8 g1f3']), illegal)).toThrow(/línea 2/);
  });
});

describe('IntervalLadderScheduler', () => {
  const scheduler = new IntervalLadderScheduler([4, 24, 72]);

  it('una jugada recién aprendida se repasa a las 4 horas', () => {
    expect(scheduler.introduce(NOW)).toEqual({
      step: 0,
      dueAt: new Date(NOW.getTime() + 4 * HOUR).toISOString(),
      introducedAt: NOW.toISOString(),
      reviews: 0,
      lapses: 0,
    });
  });

  it('cada acierto sube un peldaño, hasta el último', () => {
    const first = scheduler.review(scheduler.introduce(NOW), 'remembered', NOW);
    const second = scheduler.review(first, 'remembered', NOW);
    const third = scheduler.review(second, 'remembered', NOW);

    expect([first.step, second.step, third.step]).toEqual([1, 2, 2]);
    expect(third.dueAt).toBe(new Date(NOW.getTime() + 72 * HOUR).toISOString());
    expect(third.reviews).toBe(3);
  });

  it('un fallo vuelve al primer intervalo y cuenta como olvido', () => {
    const learned = scheduler.review(scheduler.introduce(NOW), 'remembered', NOW);
    const forgotten = scheduler.review(learned, 'forgotten', NOW);

    expect(forgotten.step).toBe(0);
    expect(forgotten.lapses).toBe(1);
    expect(forgotten.dueAt).toBe(new Date(NOW.getTime() + 4 * HOUR).toISOString());
  });

  it('rechaza intervalos vacíos o no positivos', () => {
    expect(() => new IntervalLadderScheduler([])).toThrow(RangeError);
    expect(() => new IntervalLadderScheduler([4, 0])).toThrow(RangeError);
  });
});

describe('LineDrill', () => {
  const allNew = (): DrillMode => 'learn';

  it('enseña las jugadas nuevas: la app juega las del rival y tú las tuyas', () => {
    const drill = LineDrill.start(firstLine(['d2d4 d7d5 c1f4']), allNew);

    expect(drill.step).toEqual({ kind: 'ask', mode: 'learn', expected: 'd2d4' });
    expect(drill.answer(toUciMove('e2e4'))).toEqual({ kind: 'wrong', expected: 'd2d4' });
    expect(drill.answer(toUciMove('d2d4'))).toEqual({ kind: 'correct' });
    expect(drill.step).toEqual({ kind: 'opponent', move: 'd7d5' });
    expect(drill.advance()).toBe('d7d5');
    expect(drill.answer(toUciMove('c1f4'))).toEqual({ kind: 'correct' });
    expect(drill.step).toEqual({ kind: 'done' });
    expect(drill.outcomes.map((outcome) => outcome.grade)).toEqual(['learned', 'learned']);
    expect(drill.playedMoves).toEqual(['d2d4', 'd7d5', 'c1f4']);
  });

  it('al repasar, un fallo queda como olvido y hay que repetir la jugada correcta', () => {
    const drill = LineDrill.start(firstLine(['d2d4 d7d5 c1f4']), () => 'review');

    expect(drill.answer(toUciMove('c2c4'))).toEqual({ kind: 'wrong', expected: 'd2d4' });
    expect(drill.step).toEqual({ kind: 'ask', mode: 'retry', expected: 'd2d4' });
    drill.answer(toUciMove('d2d4'));
    drill.advance();
    drill.answer(toUciMove('c1f4'));

    expect(drill.outcomes.map((outcome) => outcome.grade)).toEqual(['forgotten', 'remembered']);
  });

  it('las jugadas que aún no toca repasar las juega la app', () => {
    const compiled = firstLine(['d2d4 d7d5 c1f4']);
    const firstKey = compiled.plies[0]?.key;
    const drill = LineDrill.start(compiled, (key) => (key === firstKey ? 'known' : 'review'));

    expect(drill.step).toEqual({ kind: 'known', move: 'd2d4' });
    drill.advance();
    drill.advance();
    drill.answer(toUciMove('c1f4'));

    expect(drill.outcomes).toHaveLength(1);
  });

  it('con negras empieza el rival y no deja jugar fuera de turno', () => {
    const drill = LineDrill.start(firstLine(['e2e4 c7c6 d2d4 d7d5'], 'black'), allNew);

    expect(drill.step.kind).toBe('opponent');
    expect(() => drill.answer(toUciMove('c7c6'))).toThrow(DrillStepError);
  });

  it('al terminar, la posición es la final de la línea', () => {
    const drill = LineDrill.start(firstLine(['d2d4 d7d5 c1f4']), () => 'known');
    drill.advance();
    drill.advance();
    drill.advance();

    expect(drill.position.fen).toBe('c1f4,d2d4/d7d5 b - - 0 1');
    expect(() => drill.advance()).toThrow(DrillStepError);
  });
});

describe('summarizeRepertoire', () => {
  it('cuenta jugadas aprendidas, pendientes y nuevas, y el próximo repaso', () => {
    const book = RepertoireBook.compile(repertoire(['d2d4 d7d5 c1f4 g8f6 e2e3']), board);
    const [first, second] = [...book.cards.keys()];
    const progress = new Map([
      [first ?? '', scheduleDueIn(-1)],
      [second ?? '', scheduleDueIn(30)],
    ]);

    const summary = summarizeRepertoire(book, progress, NOW);

    expect(summary).toMatchObject({ lines: 1, moves: 3, learned: 2, due: 1, fresh: 1, conflicts: 0 });
    expect(summary.nextDueAt).toBe(scheduleDueIn(30).dueAt);
  });

  it('el modo de cada jugada depende de su repaso', () => {
    expect(drillModeOf(undefined, NOW)).toBe('learn');
    expect(drillModeOf(scheduleDueIn(-1), NOW)).toBe('review');
    expect(drillModeOf(scheduleDueIn(1), NOW)).toBe('known');
  });
});
