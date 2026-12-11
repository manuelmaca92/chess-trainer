import type { ChessPositionFactory } from '../../domain/chess/ChessPosition';
import { enrichRepertoire } from '../../domain/openings/LineEnrichment';
import type { Repertoire } from '../../domain/openings/Repertoire';
import { RepertoireBook } from '../../domain/openings/RepertoireBook';
import type { ProgressByKey } from '../../domain/openings/RepertoireProgress';
import type { ReviewSchedule } from '../../domain/openings/SpacedRepetition';
import type { RepertoireRepository, ReviewRepository } from '../ports/OpeningsPorts';
import type { CatalogAnalysis } from './CatalogAnalysis';

export class RepertoireNotFoundError extends Error {
  constructor(readonly id: string) {
    super(`No existe el repertorio ${id}`);
    this.name = 'RepertoireNotFoundError';
  }
}

/**
 * Compila cada repertorio una sola vez, completado con el análisis del catálogo, y lo recuerda. Es seguro
 * porque el id de un repertorio depende de su contenido: si las jugadas cambian, es otro repertorio.
 */
export class RepertoireBooks {
  private readonly cache = new Map<string, RepertoireBook>();

  constructor(
    private readonly repertoires: RepertoireRepository,
    private readonly positions: ChessPositionFactory,
    private readonly analysis: CatalogAnalysis,
  ) {}

  async get(id: string): Promise<RepertoireBook> {
    const cached = this.cache.get(id);
    if (cached !== undefined) return cached;
    const repertoire = await this.repertoires.get(id);
    if (repertoire === undefined) throw new RepertoireNotFoundError(id);
    return this.bookOf(repertoire);
  }

  async bookOf(repertoire: Repertoire): Promise<RepertoireBook> {
    const cached = this.cache.get(repertoire.id);
    if (cached !== undefined) return cached;
    const enriched = enrichRepertoire(repertoire, await this.analysis.get(), this.positions);
    const book = RepertoireBook.compile(enriched, this.positions);
    this.cache.set(repertoire.id, book);
    return book;
  }

  /** Compila el repertorio tal como viene, sin recordarlo: para validarlo antes de guardarlo. */
  validate(repertoire: Repertoire): RepertoireBook {
    return RepertoireBook.compile(repertoire, this.positions);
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
