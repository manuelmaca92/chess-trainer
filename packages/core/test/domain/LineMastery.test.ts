import { describe, expect, it } from 'vitest';
import {
  LineDrill,
  RepertoireBook,
  lineLevel,
  moveLevel,
  reportLine,
  summarizeRepertoire,
  toUciMove,
  type BookLine,
  type ReviewSchedule,
} from '../../src/index';
import { MoveSetBoard, line } from '../support/MoveSetBoard';

const board = new MoveSetBoard();
const NOW = new Date('2026-12-10T12:00:00.000Z');
const HOUR = 3_600_000;

function bookOf(lines: readonly string[]): RepertoireBook {
  const repertoire = { id: 'r1', name: 'Prueba', color: 'white' as const, startFen: MoveSetBoard.START, lines: lines.map(line), createdAt: NOW.toISOString() };
  return RepertoireBook.compile(repertoire, board);
}

function firstLine(moves: string): BookLine {
  const compiled = bookOf([moves]).lines[0];
  if (compiled === undefined) throw new Error('La línea de prueba no tiene jugadas tuyas');
  return compiled;
}

function schedule(step: number, extra: Partial<ReviewSchedule> = {}): ReviewSchedule {
  return { step, dueAt: new Date(NOW.getTime() + HOUR).toISOString(), introducedAt: '2026-12-01T00:00:00.000Z', reviews: step, lapses: 0, ...extra };
}

/** Responde bien a todo lo que se pregunte hasta el final. */
function playClean(drill: LineDrill): void {
  for (let step = drill.step; step.kind !== 'done'; step = drill.step) {
    if (step.kind === 'ask') drill.answer(step.expected);
    else if (step.kind === 'again') drill.again();
    else drill.advance();
  }
}

describe('Niveles de una jugada y de una línea', () => {
  it('van de nueva a dominada según cómo la jugaste y los repasos que aguantó', () => {
    expect(moveLevel(undefined)).toBe('new');
    expect(moveLevel(schedule(0, { recalled: false }))).toBe('seen');
    expect(moveLevel(schedule(0, { recalled: true }))).toBe('learned');
    expect(moveLevel(schedule(2, { recalled: true }))).toBe('learned');
    expect(moveLevel(schedule(3, { recalled: true }))).toBe('consolidated');
    expect(moveLevel(schedule(5, { recalled: true }))).toBe('mastered');
  });

  it('el progreso guardado antes de saber si fue de memoria cuenta así si ya pasó un repaso', () => {
    expect(moveLevel(schedule(0))).toBe('seen');
    expect(moveLevel(schedule(1))).toBe('learned');
  });

  it('una línea vale lo que su jugada más floja', () => {
    const compiled = firstLine('d2d4 d7d5 c1f4 g8f6 e2e3');
    const [first, second, third] = compiled.plies.filter((ply) => ply.byUser).map((ply) => ply.key);
    const progress = new Map([
      [first ?? '', schedule(5)],
      [second ?? '', schedule(3)],
      [third ?? '', schedule(0, { recalled: false })],
    ]);

    expect(lineLevel(compiled, progress)).toBe('seen');
    progress.set(third ?? '', schedule(4));
    expect(lineLevel(compiled, progress)).toBe('consolidated');
  });

  it('el informe de una línea cuenta lo que toca repasar y señala la jugada más fallada', () => {
    const compiled = firstLine('d2d4 d7d5 c1f4 g8f6 e2e3');
    const [first, second] = compiled.plies.filter((ply) => ply.byUser).map((ply) => ply.key);
    const progress = new Map([
      [first ?? '', schedule(1, { dueAt: new Date(NOW.getTime() - HOUR).toISOString(), lapses: 1 })],
      [second ?? '', schedule(0, { lapses: 3 })],
    ]);

    const report = reportLine(compiled, progress, NOW);

    expect(report).toMatchObject({ level: 'new', moves: 3, due: 1 });
    expect(report.weakest).toMatchObject({ lapses: 3, ply: { move: 'c1f4' } });
  });

  it('el resumen solo da por aprendidas las jugadas que ya jugaste de memoria', () => {
    const book = bookOf(['d2d4 d7d5 c1f4', 'd2d4 g8f6 g2g3']);
    const [first, second] = [...book.cards.keys()];
    const progress = new Map([
      [first ?? '', schedule(0, { recalled: true })],
      [second ?? '', schedule(0, { recalled: false })],
    ]);

    const summary = summarizeRepertoire(book, progress, NOW);

    expect(summary).toMatchObject({ moves: 3, learned: 1, fresh: 1 });
    expect(summary.lineLevels).toEqual({ new: 1, seen: 1, learned: 0, consolidated: 0, mastered: 0 });
  });
});

describe('Repaso inmediato y examen', () => {
  it('después de ver jugadas con flecha, la línea se repite entera de memoria', () => {
    const compiled = firstLine('d2d4 d7d5 c1f4');
    const firstKey = compiled.plies[0]?.key;
    const drill = LineDrill.start(compiled, (key) => (key === firstKey ? 'known' : 'learn'));
    playClean(drill);
    expect(drill.needsRecall).toBe(true);

    const recall = drill.recall();

    expect(recall.step).toEqual({ kind: 'ask', mode: 'recall', expected: 'd2d4' });
    playClean(recall);
    expect(recall.outcomes.map((outcome) => outcome.grade)).toEqual(['recalled', 'recalled']);
    expect(recall.needsRecall).toBe(false);
  });

  it('un fallo en el repaso inmediato no es un olvido, pero obliga a empezar de nuevo', () => {
    const recall = LineDrill.start(firstLine('d2d4 d7d5 c1f4'), () => 'learn').recall();
    recall.answer(toUciMove('d2d4'));
    recall.advance();

    expect(recall.answer(toUciMove('g1f3'))).toEqual({ kind: 'wrong', expected: 'c1f4' });
    expect(recall.step).toEqual({ kind: 'ask', mode: 'retry', expected: 'c1f4' });
    recall.answer(toUciMove('c1f4'));
    expect(recall.step).toEqual({ kind: 'again', mistakes: 1 });
    expect(recall.outcomes.map((outcome) => outcome.grade)).toEqual(['recalled']);

    recall.again();
    expect(recall.playedMoves).toEqual([]);
    playClean(recall);
    expect(recall.step).toEqual({ kind: 'done' });
    expect(recall.outcomes.map((outcome) => outcome.grade)).toEqual(['recalled', 'recalled']);
  });

  it('en el examen, acertar lo que no tocaba solo confirma; fallar es un olvido y pide repetir', () => {
    const drill = LineDrill.start(firstLine('d2d4 d7d5 c1f4'), () => 'check');

    expect(drill.step).toEqual({ kind: 'ask', mode: 'check', expected: 'd2d4' });
    drill.answer(toUciMove('d2d4'));
    drill.advance();
    drill.answer(toUciMove('e2e3'));
    playClean(drill);

    expect(drill.outcomes.map((outcome) => outcome.grade)).toEqual(['recalled', 'forgotten']);
    expect(drill.needsRecall).toBe(true);
  });

  it('un repaso sin fallos no necesita repaso inmediato', () => {
    const drill = LineDrill.start(firstLine('d2d4 d7d5 c1f4'), () => 'review');
    playClean(drill);

    expect(drill.needsRecall).toBe(false);
    expect(() => {
      drill.again();
    }).toThrow();
  });
});
