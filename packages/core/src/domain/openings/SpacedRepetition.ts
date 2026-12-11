import { requireAt } from '../shared/collections';

/** Cuándo toca volver a preguntar una jugada y cómo le ha ido al jugador con ella. */
export interface ReviewSchedule {
  /** Peldaño de la escalera de intervalos: cuanto más alto, más tiempo hasta el siguiente repaso. */
  readonly step: number;
  readonly dueAt: string;
  readonly introducedAt: string;
  readonly reviews: number;
  readonly lapses: number;
  /**
   * Si la última vez que la practicaste la jugaste de memoria, sin flecha. Lo pone la práctica, no el
   * algoritmo de repasos. Falta en el progreso guardado antes de existir: ver `playedFromMemory`.
   */
  readonly recalled?: boolean;
}

/** El progreso de una tarjeta: tu jugada en una posición de un repertorio. */
export interface CardProgress {
  readonly repertoireId: string;
  readonly key: string;
  readonly schedule: ReviewSchedule;
}

/** En aperturas la respuesta es binaria: jugaste la de tu repertorio o no. */
export type ReviewGrade = 'remembered' | 'forgotten';

/** Strategy: el algoritmo de repetición espaciada se puede cambiar (por ejemplo, por FSRS) sin tocar el resto. */
export interface ReviewScheduler {
  introduce(now: Date): ReviewSchedule;
  review(schedule: ReviewSchedule, grade: ReviewGrade, now: Date): ReviewSchedule;
}

const HOUR_MS = 3_600_000;
const DAY_HOURS = 24;

/** 4 horas, 1 día, 3 días, 1 semana, 2 semanas, 1 mes, 3 meses y 6 meses. */
export const DEFAULT_REVIEW_INTERVALS_HOURS: readonly number[] = [
  4,
  DAY_HOURS,
  3 * DAY_HOURS,
  7 * DAY_HOURS,
  14 * DAY_HOURS,
  30 * DAY_HOURS,
  90 * DAY_HOURS,
  180 * DAY_HOURS,
];

/**
 * Escalera de intervalos fijos: cada acierto sube un peldaño y cada fallo vuelve al primero.
 * Es el esquema de los entrenadores de aperturas más usados y encaja con respuestas de sí o no.
 */
export class IntervalLadderScheduler implements ReviewScheduler {
  constructor(private readonly intervalsInHours: readonly number[] = DEFAULT_REVIEW_INTERVALS_HOURS) {
    if (intervalsInHours.length === 0 || intervalsInHours.some((hours) => !(hours > 0))) {
      throw new RangeError('Los intervalos de repaso deben ser positivos y al menos uno');
    }
  }

  introduce(now: Date): ReviewSchedule {
    return { step: 0, dueAt: this.dueFrom(now, 0), introducedAt: now.toISOString(), reviews: 0, lapses: 0 };
  }

  review(schedule: ReviewSchedule, grade: ReviewGrade, now: Date): ReviewSchedule {
    const remembered = grade === 'remembered';
    const step = remembered ? Math.min(schedule.step + 1, this.intervalsInHours.length - 1) : 0;
    return {
      ...schedule,
      step,
      dueAt: this.dueFrom(now, step),
      reviews: schedule.reviews + 1,
      lapses: schedule.lapses + (remembered ? 0 : 1),
    };
  }

  private dueFrom(now: Date, step: number): string {
    return new Date(now.getTime() + requireAt(this.intervalsInHours, step) * HOUR_MS).toISOString();
  }
}

export function isDue(schedule: ReviewSchedule, now: Date): boolean {
  return Date.parse(schedule.dueAt) <= now.getTime();
}
