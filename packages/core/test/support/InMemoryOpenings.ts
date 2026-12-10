import type {
  CardProgress,
  LibraryEntry,
  ParsedRepertoire,
  Repertoire,
  RepertoireLibrary,
  RepertoireParser,
  RepertoireRepository,
  ReviewRepository,
} from '../../src/index';
import { MoveSetBoard, line } from './MoveSetBoard';

export class InMemoryOpeningsRepository implements RepertoireRepository, ReviewRepository {
  readonly repertoires = new Map<string, Repertoire>();
  readonly progress = new Map<string, CardProgress>();

  list(): Promise<readonly Repertoire[]> {
    return Promise.resolve([...this.repertoires.values()]);
  }

  get(id: string): Promise<Repertoire | undefined> {
    return Promise.resolve(this.repertoires.get(id));
  }

  save(repertoire: Repertoire): Promise<void> {
    this.repertoires.set(repertoire.id, repertoire);
    return Promise.resolve();
  }

  remove(id: string): Promise<void> {
    this.repertoires.delete(id);
    for (const [key, entry] of this.progress) {
      if (entry.repertoireId === id) this.progress.delete(key);
    }
    return Promise.resolve();
  }

  progressOf(repertoireId: string): Promise<readonly CardProgress[]> {
    return Promise.resolve([...this.progress.values()].filter((entry) => entry.repertoireId === repertoireId));
  }

  saveProgress(entries: readonly CardProgress[]): Promise<void> {
    for (const entry of entries) this.progress.set(`${entry.repertoireId}|${entry.key}`, entry);
    return Promise.resolve();
  }
}

/** "Formato" de prueba: una línea por renglón, jugadas UCI separadas por espacios; `# nombre` sugiere el nombre. */
export class LinesParser implements RepertoireParser {
  parse(text: string): ParsedRepertoire {
    const rows = text.split('\n').map((row) => row.trim()).filter((row) => row !== '');
    const title = rows.find((row) => row.startsWith('#'));
    return {
      suggestedName: title?.slice(1).trim(),
      startFen: MoveSetBoard.START,
      lines: rows.filter((row) => !row.startsWith('#')).map(line),
      skippedChapters: 0,
    };
  }
}

export class FixedLibrary implements RepertoireLibrary {
  constructor(private readonly entries: readonly (LibraryEntry & { readonly text: string })[]) {}

  list(): Promise<readonly LibraryEntry[]> {
    return Promise.resolve(this.entries);
  }

  pgnOf(entryId: string): Promise<string> {
    const entry = this.entries.find((candidate) => candidate.id === entryId);
    return entry === undefined ? Promise.reject(new Error(`No existe ${entryId}`)) : Promise.resolve(entry.text);
  }
}
