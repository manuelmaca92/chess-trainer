import type { Color } from '../../domain/chess/Color';
import type { Fen } from '../../domain/chess/Fen';
import type { AnalyzedPosition } from '../../domain/openings/OpeningAnalysis';
import type { NamedOpening } from '../../domain/openings/OpeningCatalog';
import type { Repertoire, RepertoireLine } from '../../domain/openings/Repertoire';
import type { CardProgress } from '../../domain/openings/SpacedRepetition';

/** Dónde se guardan los repertorios del jugador (en el navegador, IndexedDB). */
export interface RepertoireRepository {
  /** Del más antiguo al más reciente. */
  list(): Promise<readonly Repertoire[]>;
  get(id: string): Promise<Repertoire | undefined>;
  save(repertoire: Repertoire): Promise<void>;
  /** Borra el repertorio y todo su progreso en una sola operación. */
  remove(id: string): Promise<void>;
}

/** El progreso de repaso de cada jugada. */
export interface ReviewRepository {
  progressOf(repertoireId: string): Promise<readonly CardProgress[]>;
  saveProgress(entries: readonly CardProgress[]): Promise<void>;
}

/** Un repertorio leído de un formato de texto (PGN), todavía sin nombre ni color decididos. */
export interface ParsedRepertoire {
  readonly suggestedName?: string;
  readonly startFen: Fen;
  readonly lines: readonly RepertoireLine[];
  /** Capítulos que no se pudieron usar (por ejemplo, porque empiezan en otra posición). */
  readonly skippedChapters: number;
}

/** Lee repertorios en texto; lanza un error con un mensaje claro si el texto no es válido. */
export interface RepertoireParser {
  parse(text: string): ParsedRepertoire;
}

export interface LibraryEntry {
  readonly id: string;
  readonly name: string;
  readonly color: Color;
  readonly description: string;
}

/** Repertorios de ejemplo que trae la app para empezar sin tener que importar nada. */
export interface RepertoireLibrary {
  list(): Promise<readonly LibraryEntry[]>;
  pgnOf(entryId: string): Promise<string>;
}

/** El catálogo de aperturas con nombre (en la app, el de Lichess, que viaja con ella). */
export interface OpeningCatalogSource {
  list(): Promise<readonly NamedOpening[]>;
}

/** El análisis de Stockfish de las posiciones del catálogo (en la app, un archivo que viaja con ella). */
export interface OpeningAnalysisSource {
  load(): Promise<readonly AnalyzedPosition[]>;
}
