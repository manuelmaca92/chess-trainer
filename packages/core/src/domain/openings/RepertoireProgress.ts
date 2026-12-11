import type { Color } from '../chess/Color';
import type { DrillMode } from './LineDrill';
import { countLevels, lineLevel, moveLevel, type LevelCounts } from './LineMastery';
import type { RepertoireBook } from './RepertoireBook';
import { isDue, type ReviewSchedule } from './SpacedRepetition';

/** Progreso de cada tarjeta de un repertorio, por posición. */
export type ProgressByKey = ReadonlyMap<string, ReviewSchedule>;

export interface RepertoireSummary {
  readonly id: string;
  readonly name: string;
  readonly color: Color;
  readonly lines: number;
  /** Jugadas tuyas en el repertorio (una por posición). */
  readonly moves: number;
  /** Jugadas que ya jugaste de memoria (no solo con la flecha): aprendidas, consolidadas o dominadas. */
  readonly learned: number;
  readonly due: number;
  /** Jugadas que aún no has visto. */
  readonly fresh: number;
  /** Cuántas líneas hay en cada nivel. */
  readonly lineLevels: LevelCounts;
  /** Próximo repaso de las jugadas aprendidas que aún no tocan. */
  readonly nextDueAt?: string;
  readonly conflicts: number;
}

/** En la práctica normal: lo nuevo se enseña, lo que toca se pregunta y lo demás lo juega la app. */
export function drillModeOf(schedule: ReviewSchedule | undefined, now: Date): DrillMode {
  if (schedule === undefined) return 'learn';
  return isDue(schedule, now) ? 'review' : 'known';
}

/** En un examen se pregunta todo: lo que toca cuenta como repaso y lo demás solo comprueba que lo sabes. */
export function examModeOf(schedule: ReviewSchedule | undefined, now: Date): DrillMode {
  if (schedule === undefined) return 'learn';
  return isDue(schedule, now) ? 'review' : 'check';
}

export function summarizeRepertoire(book: RepertoireBook, progress: ProgressByKey, now: Date): RepertoireSummary {
  const schedules = [...book.cards.keys()].map((key) => progress.get(key));
  const started = schedules.filter((schedule) => schedule !== undefined);
  const pending = started.filter((schedule) => !isDue(schedule, now)).map((schedule) => schedule.dueAt);
  const moveLevels = countLevels(schedules.map((schedule) => moveLevel(schedule)));
  const { id, name, color } = book.repertoire;
  return {
    id,
    name,
    color,
    lines: book.lines.length,
    moves: book.cards.size,
    learned: moveLevels.learned + moveLevels.consolidated + moveLevels.mastered,
    due: started.length - pending.length,
    fresh: moveLevels.new,
    lineLevels: countLevels(book.lines.map((line) => lineLevel(line, progress))),
    nextDueAt: pending.sort()[0],
    conflicts: book.conflicts.length,
  };
}
