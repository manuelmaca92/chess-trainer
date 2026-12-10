import type { Color } from '../chess/Color';
import type { DrillMode } from './LineDrill';
import type { BookLine, RepertoireBook } from './RepertoireBook';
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
  readonly learned: number;
  readonly due: number;
  readonly fresh: number;
  /** Próximo repaso de las jugadas aprendidas que aún no tocan. */
  readonly nextDueAt?: string;
  readonly conflicts: number;
}

export function drillModeOf(schedule: ReviewSchedule | undefined, now: Date): DrillMode {
  if (schedule === undefined) return 'learn';
  return isDue(schedule, now) ? 'review' : 'known';
}

export function summarizeRepertoire(book: RepertoireBook, progress: ProgressByKey, now: Date): RepertoireSummary {
  const schedules = [...book.cards.keys()].map((key) => progress.get(key));
  const learned = schedules.filter((schedule) => schedule !== undefined);
  const pending = learned.filter((schedule) => !isDue(schedule, now)).map((schedule) => schedule.dueAt);
  const { id, name, color } = book.repertoire;
  return {
    id,
    name,
    color,
    lines: book.lines.length,
    moves: book.cards.size,
    learned: learned.length,
    due: learned.length - pending.length,
    fresh: schedules.length - learned.length,
    nextDueAt: pending.sort()[0],
    conflicts: book.conflicts.length,
  };
}

/** Claves de las jugadas tuyas de una línea, en orden. */
export function userKeysOf(line: BookLine): string[] {
  return line.plies.filter((ply) => ply.byUser).map((ply) => ply.key);
}
