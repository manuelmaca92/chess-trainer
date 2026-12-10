import type { Color } from '../../domain/chess/Color';
import { OpeningCatalog } from '../../domain/openings/OpeningCatalog';
import { STANDARD_START_FEN } from '../../domain/openings/Repertoire';
import type { OpeningCatalogSource } from '../ports/OpeningsPorts';
import type { ImportResult, RepertoireSaver } from './OpeningsUseCases';

export class OpeningNotFoundError extends Error {
  constructor(readonly openingName: string) {
    super(`El catálogo no tiene la apertura "${openingName}"`);
    this.name = 'OpeningNotFoundError';
  }
}

/** Las aperturas del catálogo: se cargan una sola vez y cualquiera se puede aprender con blancas o con negras. */
export class CatalogOpenings {
  private loading: Promise<OpeningCatalog> | undefined;

  constructor(
    private readonly source: OpeningCatalogSource,
    private readonly saver: RepertoireSaver,
  ) {}

  catalog(): Promise<OpeningCatalog> {
    this.loading ??= this.source
      .list()
      .then((openings) => OpeningCatalog.of(openings))
      .catch((error: unknown) => {
        this.loading = undefined;
        throw error;
      });
    return this.loading;
  }

  /** Arma un repertorio con la apertura y todas sus subvariantes, para jugarla con `color`. */
  async add(name: string, color: Color): Promise<ImportResult> {
    const catalog = await this.catalog();
    if (catalog.get(name) === undefined) throw new OpeningNotFoundError(name);
    const summary = await this.saver.save({ name, color, startFen: STANDARD_START_FEN, lines: catalog.linesOf(name) });
    return { summary, skippedChapters: 0 };
  }
}
