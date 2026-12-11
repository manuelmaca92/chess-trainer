import { userKeysOf, type BookLine, type LinePly } from './RepertoireBook';
import { isDue, type ReviewSchedule } from './SpacedRepetition';

/**
 * Lo bien que sabes una jugada o una línea, de menos a más: nueva (no la has visto), vista (la jugaste
 * con flecha), aprendida (la jugaste de memoria), consolidada y dominada (aguantó repasos largos).
 */
export type MasteryLevel = 'new' | 'seen' | 'learned' | 'consolidated' | 'mastered';

export const MASTERY_LEVELS: readonly MasteryLevel[] = ['new', 'seen', 'learned', 'consolidated', 'mastered'];

/** Desde qué peldaño de la escalera de repasos una jugada cuenta como consolidada o dominada. */
export interface MasteryThresholds {
  readonly consolidatedStep: number;
  readonly masteredStep: number;
}

/**
 * Con la escalera por defecto (4 h, 1 día, 3 días, 7, 14…): el peldaño 3 se alcanza al aguantar el
 * repaso de 3 días y el 5, el de 2 semanas. Un fallo devuelve la jugada al peldaño 0.
 */
export const DEFAULT_MASTERY_THRESHOLDS: MasteryThresholds = { consolidatedStep: 3, masteredStep: 5 };

/** Progreso de cada jugada, por posición. */
type Progress = ReadonlyMap<string, ReviewSchedule>;

/** Si la última vez la jugaste de memoria. El progreso de antes de guardarlo cuenta así si ya pasó algún repaso. */
export function playedFromMemory(schedule: ReviewSchedule): boolean {
  return schedule.recalled ?? schedule.step > 0;
}

export function moveLevel(schedule: ReviewSchedule | undefined, thresholds = DEFAULT_MASTERY_THRESHOLDS): MasteryLevel {
  if (schedule === undefined) return 'new';
  if (schedule.step >= thresholds.masteredStep) return 'mastered';
  if (schedule.step >= thresholds.consolidatedStep) return 'consolidated';
  return playedFromMemory(schedule) ? 'learned' : 'seen';
}

/** Una línea vale lo que su jugada más floja: si dudas en una, no la sabes entera. */
export function lineLevel(line: BookLine, progress: Progress, thresholds = DEFAULT_MASTERY_THRESHOLDS): MasteryLevel {
  const ranks = userKeysOf(line).map((key) => MASTERY_LEVELS.indexOf(moveLevel(progress.get(key), thresholds)));
  return MASTERY_LEVELS[Math.min(...ranks)] ?? 'new';
}

/** Cuántas cosas (jugadas o líneas) hay en cada nivel. */
export type LevelCounts = Readonly<Record<MasteryLevel, number>>;

export function countLevels(levels: readonly MasteryLevel[]): LevelCounts {
  const counts: Record<MasteryLevel, number> = { new: 0, seen: 0, learned: 0, consolidated: 0, mastered: 0 };
  for (const level of levels) counts[level] += 1;
  return counts;
}

/** Cómo vas con una línea, para mostrarla en la lista de líneas de un repertorio. */
export interface LineReport {
  readonly line: BookLine;
  readonly level: MasteryLevel;
  /** Jugadas tuyas en la línea y cuántas toca repasar ya. */
  readonly moves: number;
  readonly due: number;
  /** Tu jugada de la línea que más veces has fallado, si fallaste alguna. */
  readonly weakest?: { readonly ply: LinePly; readonly lapses: number };
}

export function reportLine(line: BookLine, progress: Progress, now: Date, thresholds = DEFAULT_MASTERY_THRESHOLDS): LineReport {
  const own = line.plies.filter((ply) => ply.byUser);
  const due = own.filter((ply) => {
    const schedule = progress.get(ply.key);
    return schedule !== undefined && isDue(schedule, now);
  });
  return { line, level: lineLevel(line, progress, thresholds), moves: own.length, due: due.length, weakest: weakestOf(own, progress) };
}

function weakestOf(plies: readonly LinePly[], progress: Progress): LineReport['weakest'] {
  let weakest: LineReport['weakest'];
  for (const ply of plies) {
    const lapses = progress.get(ply.key)?.lapses ?? 0;
    if (lapses > (weakest?.lapses ?? 0)) weakest = { ply, lapses };
  }
  return weakest;
}
