import { describe, expect, it } from 'vitest';
import {
  EmptyRepertoireError,
  LineNotFoundError,
  OpeningNotFoundError,
  RepertoireNotFoundError,
  createOpeningsTrainer,
  toUciMove,
  type DrillMode,
  type LineAssignment,
  type LineDrill,
  type LineRecord,
  type NamedOpening,
  type OpeningCatalogSource,
  type OpeningsSettings,
  type OpeningsTrainer,
} from '../../src/index';
import { FixedLibrary, InMemoryOpeningsRepository, LinesParser } from '../support/InMemoryOpenings';
import { MoveSetBoard } from '../support/MoveSetBoard';

const HOUR = 3_600_000;
const LONDON = '# Londres\nd2d4 d7d5 c1f4 g8f6 e2e3\nd2d4 g8f6 c1f4 g7g6 e2e3';

class FakeClock {
  current = new Date('2026-12-10T12:00:00.000Z');

  now(): Date {
    return this.current;
  }

  advanceHours(hours: number): void {
    this.current = new Date(this.current.getTime() + hours * HOUR);
  }
}

const CATALOG: readonly NamedOpening[] = [
  { eco: 'D00', name: "Queen's Pawn Game", moves: ['d2d4', 'd7d5'].map(toUciMove) },
  { eco: 'D02', name: "Queen's Pawn Game: London System", moves: ['d2d4', 'd7d5', 'c1f4'].map(toUciMove) },
  { eco: 'D02', name: "Queen's Pawn Game: London System, Main Line", moves: ['d2d4', 'd7d5', 'c1f4', 'g8f6', 'e2e3'].map(toUciMove) },
  { eco: 'D06', name: "Queen's Gambit", moves: ['d2d4', 'd7d5', 'c2c4'].map(toUciMove) },
];

/** Catálogo de prueba que cuenta cuántas veces se carga. */
class FixedCatalog implements OpeningCatalogSource {
  loads = 0;

  list(): Promise<readonly NamedOpening[]> {
    this.loads++;
    return Promise.resolve(CATALOG);
  }
}

function setup(settings?: OpeningsSettings) {
  const storage = new InMemoryOpeningsRepository();
  const clock = new FakeClock();
  const library = new FixedLibrary([{ id: 'caro', name: 'Caro-Kann', color: 'black', description: 'Contra 1.e4', text: 'e2e4 c7c6 d2d4 d7d5' }]);
  const catalog = new FixedCatalog();
  const trainer = createOpeningsTrainer({
    repertoires: storage,
    reviews: storage,
    parser: new LinesParser(),
    library,
    catalog,
    positions: new MoveSetBoard(),
    clock,
    settings,
  });
  return { trainer, storage, clock, catalog };
}

function drillOf(assignment: LineAssignment): LineDrill {
  if (assignment.kind !== 'drill') throw new Error(`Se esperaba una línea y llegó "${assignment.kind}"`);
  return assignment.drill;
}

/** Juega la línea entera sin errores y devuelve el modo con el que se preguntó cada jugada tuya. */
function playThrough(drill: LineDrill): DrillMode[] {
  const modes: DrillMode[] = [];
  for (let step = drill.step; step.kind !== 'done'; step = drill.step) {
    if (step.kind === 'again') drill.again();
    else if (step.kind === 'ask') {
      modes.push(step.mode === 'retry' ? 'review' : step.mode);
      drill.answer(step.expected);
    } else {
      if (step.kind === 'known') modes.push('known');
      drill.advance();
    }
  }
  return modes;
}

/** Registra lo practicado y, si se vio alguna flecha, hace el repaso inmediato de memoria, como la app. */
async function finishDrill(trainer: OpeningsTrainer, id: string, drill: LineDrill): Promise<LineRecord> {
  const record = await trainer.record(id, drill.line.index, drill.outcomes);
  if (!drill.needsRecall) return record;
  const recall = drill.recall();
  playThrough(recall);
  return trainer.record(id, recall.line.index, recall.outcomes);
}

/** Aprende la siguiente línea que toca: la juega con flechas y la repite de memoria. */
async function learnNextLine(trainer: OpeningsTrainer, id: string): Promise<LineRecord> {
  const drill = drillOf(await trainer.nextLine(id));
  playThrough(drill);
  return finishDrill(trainer, id, drill);
}

describe('Entrenador de aperturas', () => {
  it('importa un repertorio con el nombre sugerido y lo resume', async () => {
    const { trainer } = setup();

    const result = await trainer.importPgn(LONDON, { color: 'white' });

    expect(result.summary).toMatchObject({ name: 'Londres', color: 'white', lines: 2, moves: 5, fresh: 5, learned: 0, due: 0 });
    expect(await trainer.list()).toHaveLength(1);
  });

  it('importar otra vez el mismo contenido no lo duplica ni pierde el progreso', async () => {
    const { trainer } = setup();
    const { summary } = await trainer.importPgn(LONDON, { color: 'white' });
    await learnNextLine(trainer, summary.id);

    const again = await trainer.importPgn(LONDON, { color: 'white', name: 'Mi Londres' });

    expect(again.summary.id).toBe(summary.id);
    expect(again.summary).toMatchObject({ name: 'Mi Londres', learned: 3 });
    expect(await trainer.list()).toHaveLength(1);
  });

  it('rechaza un repertorio sin jugadas del color elegido', async () => {
    const { trainer } = setup();

    await expect(trainer.importPgn('d2d4', { color: 'black' })).rejects.toThrow(EmptyRepertoireError);
  });

  it('enseña las líneas nuevas y luego las repasa cuando toca', async () => {
    const { trainer, clock } = setup();
    const { summary } = await trainer.importPgn(LONDON, { color: 'white' });

    const first = drillOf(await trainer.nextLine(summary.id));
    expect(playThrough(first)).toEqual(['learn', 'learn', 'learn']);
    const afterFirst = await trainer.record(summary.id, first.line.index, first.outcomes);
    expect(afterFirst).toMatchObject({ level: 'seen', summary: { learned: 0, fresh: 2, due: 0 } });
    expect(afterFirst.summary.nextDueAt).toBe(new Date(clock.now().getTime() + 4 * HOUR).toISOString());

    expect(first.needsRecall).toBe(true);
    const recall = first.recall();
    expect(playThrough(recall)).toEqual(['recall', 'recall', 'recall']);
    const recalled = await trainer.record(summary.id, recall.line.index, recall.outcomes);
    expect(recalled).toMatchObject({ level: 'learned', summary: { learned: 3, nextDueAt: afterFirst.summary.nextDueAt } });

    const second = drillOf(await trainer.nextLine(summary.id));
    expect(playThrough(second)).toEqual(['known', 'learn', 'learn']);
    await finishDrill(trainer, summary.id, second);

    const idle = await trainer.nextLine(summary.id);
    expect(idle).toMatchObject({ kind: 'idle', newLimitReached: false, summary: { learned: 5, fresh: 0 } });

    clock.advanceHours(5);
    expect(playThrough(drillOf(await trainer.nextLine(summary.id)))).toEqual(['review', 'review', 'review']);
  });

  it('un fallo al repasar vuelve a programar la jugada para pronto', async () => {
    const { trainer, clock } = setup();
    const { summary } = await trainer.importPgn('d2d4 d7d5 c1f4', { color: 'white' });
    await learnNextLine(trainer, summary.id);
    clock.advanceHours(5);
    await learnNextLine(trainer, summary.id);
    clock.advanceHours(25);
    const drill = drillOf(await trainer.nextLine(summary.id));
    expect(drill.answer(toUciMove('e2e4')).kind).toBe('wrong');
    playThrough(drill);

    const after = await trainer.record(summary.id, drill.line.index, drill.outcomes);

    expect(after.summary.nextDueAt).toBe(new Date(clock.now().getTime() + 4 * HOUR).toISOString());
    expect(after.level).toBe('seen');
    expect(drill.needsRecall).toBe(true);
  });

  it('lista las líneas con su nivel, lo que toca repasar y la jugada más fallada', async () => {
    const { trainer, clock } = setup();
    const { summary } = await trainer.importPgn(LONDON, { color: 'white' });
    await learnNextLine(trainer, summary.id);
    clock.advanceHours(5);
    const review = drillOf(await trainer.nextLine(summary.id));
    review.answer(toUciMove('e2e4'));
    playThrough(review);
    await finishDrill(trainer, summary.id, review);

    const { lines, summary: overview } = await trainer.lines(summary.id);

    expect(lines.map((report) => report.level)).toEqual(['learned', 'new']);
    expect(lines[0]).toMatchObject({ moves: 3, due: 0, weakest: { lapses: 1, ply: { move: 'd2d4' } } });
    // La segunda línea también empieza con 1.d4: comparte esa tarjeta y su fallo.
    expect(lines[1]).toMatchObject({ moves: 3, due: 0, weakest: { lapses: 1, ply: { move: 'd2d4' } } });
    expect(overview.lineLevels).toMatchObject({ learned: 1, new: 1 });
  });

  it('el examen pregunta todas tus jugadas aunque no toque, sin adelantar sus repasos', async () => {
    const { trainer } = setup();
    const { summary } = await trainer.importPgn(LONDON, { color: 'white' });
    const learned = await learnNextLine(trainer, summary.id);

    const exam = drillOf(await trainer.exam(summary.id, 0));
    expect(playThrough(exam)).toEqual(['check', 'check', 'check']);
    const record = await finishDrill(trainer, summary.id, exam);

    expect(exam.needsRecall).toBe(false);
    expect(exam.outcomes.map((outcome) => outcome.grade)).toEqual(['recalled', 'recalled', 'recalled']);
    expect(record).toMatchObject({ level: 'learned', summary: { nextDueAt: learned.summary.nextDueAt } });
  });

  it('un fallo en el examen manda esa jugada a repasar y pide repetir la línea de memoria', async () => {
    const { trainer, clock } = setup();
    const { summary } = await trainer.importPgn(LONDON, { color: 'white' });
    await learnNextLine(trainer, summary.id);
    clock.advanceHours(1);

    const exam = drillOf(await trainer.exam(summary.id, 0));
    expect(exam.answer(toUciMove('c2c4')).kind).toBe('wrong');
    playThrough(exam);
    const failed = await trainer.record(summary.id, exam.line.index, exam.outcomes);
    expect(failed.level).toBe('seen');
    expect(failed.summary.nextDueAt).toBe(new Date(clock.now().getTime() + 3 * HOUR).toISOString());

    expect(exam.needsRecall).toBe(true);
    const recall = exam.recall();
    playThrough(recall);
    expect((await trainer.record(summary.id, recall.line.index, recall.outcomes)).level).toBe('learned');
  });

  it('no examina de una línea que no existe', async () => {
    const { trainer } = setup();
    const { summary } = await trainer.importPgn(LONDON, { color: 'white' });

    await expect(trainer.exam(summary.id, 7)).rejects.toThrow(LineNotFoundError);
  });

  it('respeta el límite de jugadas nuevas por día, salvo que pidas aprender más', async () => {
    const { trainer } = setup({ newMovesPerDay: 2 });
    const { summary } = await trainer.importPgn(LONDON, { color: 'white' });
    await learnNextLine(trainer, summary.id);

    expect(await trainer.nextLine(summary.id)).toMatchObject({ kind: 'idle', newLimitReached: true });
    expect((await trainer.nextLine(summary.id, { extraNew: true })).kind).toBe('drill');
  });

  it('añade repertorios de la biblioteca con su nombre y color', async () => {
    const { trainer } = setup();

    const { summary } = await trainer.addFromLibrary('caro');

    expect(summary).toMatchObject({ name: 'Caro-Kann', color: 'black', moves: 2 });
    await expect(trainer.addFromLibrary('no-existe')).rejects.toThrow(RepertoireNotFoundError);
  });

  it('una apertura del catálogo se aprende con todas sus subvariantes, con el color que elijas', async () => {
    const { trainer } = setup();

    const asWhite = await trainer.addOpening("Queen's Pawn Game: London System", 'white');
    const asBlack = await trainer.addOpening("Queen's Pawn Game: London System", 'black');

    expect(asWhite.summary).toMatchObject({ name: "Queen's Pawn Game: London System", color: 'white', lines: 1, moves: 3 });
    expect(asBlack.summary).toMatchObject({ color: 'black', lines: 1, moves: 2 });
    expect(await trainer.list()).toHaveLength(2);
  });

  it('una familia reúne todas sus variantes, y el catálogo se carga una sola vez', async () => {
    const { trainer, catalog } = setup();

    const family = await trainer.addOpening("Queen's Pawn Game", 'black');

    expect(family.summary).toMatchObject({ lines: 1, moves: 2 });
    expect((await trainer.catalog()).families().map((group) => group.name)).toEqual(["Queen's Pawn Game", "Queen's Gambit"]);
    expect(catalog.loads).toBe(1);
  });

  it('avisa si la apertura no está en el catálogo', async () => {
    const { trainer } = setup();

    await expect(trainer.addOpening('Apertura inventada', 'white')).rejects.toThrow(OpeningNotFoundError);
  });

  it('al borrar un repertorio se borra también su progreso', async () => {
    const { trainer, storage } = setup();
    const { summary } = await trainer.importPgn(LONDON, { color: 'white' });
    await learnNextLine(trainer, summary.id);

    await trainer.remove(summary.id);

    expect(await trainer.list()).toEqual([]);
    expect(storage.progress.size).toBe(0);
    await expect(trainer.nextLine(summary.id)).rejects.toThrow(RepertoireNotFoundError);
  });
});

