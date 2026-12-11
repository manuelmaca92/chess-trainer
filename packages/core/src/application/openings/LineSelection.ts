import { isDue } from '../../domain/openings/SpacedRepetition';
import { userKeysOf, type BookLine, type RepertoireBook } from '../../domain/openings/RepertoireBook';
import type { ProgressByKey } from '../../domain/openings/RepertoireProgress';

export interface LineSelectionContext {
  readonly book: RepertoireBook;
  readonly progress: ProgressByKey;
  readonly now: Date;
  /** false cuando ya se aprendieron suficientes jugadas nuevas por hoy. */
  readonly allowNew: boolean;
}

/** Strategy: qué línea practicar ahora. */
export interface LineSelectionStrategy {
  choose(context: LineSelectionContext): BookLine | undefined;
}

interface DueLine {
  readonly line: BookLine;
  readonly earliest: number;
  readonly count: number;
}

/**
 * Primero lo que toca repasar (la línea con el repaso más atrasado; si empatan, la que tiene más);
 * si no hay nada pendiente, la primera línea del repertorio que tenga jugadas nuevas.
 */
export class DueFirstLineSelection implements LineSelectionStrategy {
  choose({ book, progress, now, allowNew }: LineSelectionContext): BookLine | undefined {
    const due = book.lines
      .map((line) => dueLineOf(line, progress, now))
      .filter((candidate) => candidate !== undefined)
      .sort((first, second) => first.earliest - second.earliest || second.count - first.count)[0];
    if (due !== undefined) return due.line;
    if (!allowNew) return undefined;
    return book.lines.find((line) => userKeysOf(line).some((key) => !progress.has(key)));
  }
}

function dueLineOf(line: BookLine, progress: ProgressByKey, now: Date): DueLine | undefined {
  const dueTimes = userKeysOf(line).flatMap((key) => {
    const schedule = progress.get(key);
    return schedule !== undefined && isDue(schedule, now) ? [Date.parse(schedule.dueAt)] : [];
  });
  if (dueTimes.length === 0) return undefined;
  return { line, earliest: Math.min(...dueTimes), count: dueTimes.length };
}
