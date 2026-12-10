import type { ChessPositionFactory } from '../../domain/chess/ChessPosition';
import type { Repertoire } from '../../domain/openings/Repertoire';
import { RepertoireBook } from '../../domain/openings/RepertoireBook';
import type { ProgressByKey } from '../../domain/openings/RepertoireProgress';
import type { ReviewSchedule } from '../../domain/openings/SpacedRepetition';
import type { RepertoireRepository, ReviewRepository } from '../ports/OpeningsPorts';

export class RepertoireNotFoundError extends Error {
  constructor(readonly id: string) {
    super(`No existe el repertorio ${id}`);
    this.name = 'RepertoireNotFoundError';
  }
}

/**
 * Compila cada repertorio una sola vez y lo recuerda. Es seguro porque el id de un repertorio
 * depende de su contenido: si las jugadas cambian, es otro repertorio.
 */
export class RepertoireBooks {
  private readonly cache = new Map<string, RepertoireBook>();

  constructor(
    private readonly repertoires: RepertoireRepository,
    private readonly positions: ChessPositionFactory,
  ) {}

  async get(id: string): Promise<RepertoireBook> {
    const cached = this.cache.get(id);
    if (cached !== undefined) return cached;
    const repertoire = await this.repertoires.get(id);
    if (repertoire === undefined) throw new RepertoireNotFoundError(id);
    return this.remember(this.compile(repertoire));
  }

  bookOf(repertoire: Repertoire): RepertoireBook {
    return this.cache.get(repertoire.id) ?? this.remember(this.compile(repertoire));
  }

  /** Compila sin recordar: para validar un repertorio antes de guardarlo. */
  compile(repertoire: Repertoire): RepertoireBook {
    return RepertoireBook.compile(repertoire, this.positions);
  }

  remember(book: RepertoireBook): RepertoireBook {
    this.cache.set(book.repertoire.id, book);
    return book;
  }

  forget(id: string): void {
    this.cache.delete(id);
  }
}

export async function progressOf(reviews: ReviewRepository, repertoireId: string): Promise<Map<string, ReviewSchedule>> {
  const entries = await reviews.progressOf(repertoireId);
  return new Map(entries.map((entry) => [entry.key, entry.schedule]));
}

const DAY_MS = 86_400_000;

/** Jugadas aprendidas en las últimas 24 horas (ventana móvil: no depende de la zona horaria). */
export function introducedInLastDay(progress: ProgressByKey, now: Date): number {
  const since = now.getTime() - DAY_MS;
  return [...progress.values()].filter((schedule) => Date.parse(schedule.introducedAt) > since).length;
}
