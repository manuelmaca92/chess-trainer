import { appendFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { pathToFileURL } from 'node:url';
import {
  ChessJsPositionFactory,
  FetchRepertoireLibrary,
  PgnRepertoireParser,
  decodeAnalyzedPosition,
  encodeAnalyzedPosition,
  parseOpenings,
  serializeOpeningAnalysis,
} from '@chess-trainer/adapters';
import { readLocalFile } from '@chess-trainer/adapters/node';
import {
  AnalyzeOpeningCatalog,
  OperationCancelledError,
  STANDARD_START_FEN,
  positionKey,
  type AnalyzedPosition,
  type CatalogAnalysisObserver,
  type CatalogAnalysisProgress,
  type ChessEngine,
  type UciMove,
} from '@chess-trainer/core';
import { OPENING_ANALYSIS_HELP, parseOpeningAnalysisOptions, type OpeningAnalysisOptions } from './cli/openingAnalysisOptions';
import { ProcessCancellation } from './cli/ProcessCancellation';
import { runCli } from './cli/runCli';
import { createStockfishEngine } from './composition/createStockfishEngine';

/** Cada cuántas posiciones se informa del avance. */
const REPORT_EVERY = 100;

type Line = readonly UciMove[];

/** Raíz de composición: lee el catálogo y los repertorios listos, los analiza con Stockfish y escribe el archivo que usa la app. */
async function main(argv: readonly string[]): Promise<void> {
  const options = parseOpeningAnalysisOptions(argv);
  if (options === 'help') {
    console.log(OPENING_ANALYSIS_HELP);
    return;
  }
  const catalog = parseOpenings(JSON.parse(await readFile(options.catalogPath, 'utf8'))).map((opening) => opening.moves);
  const library = await libraryLines(options.libraryPath);
  console.log(`${catalog.length} aperturas del catálogo y ${library.length} líneas de los repertorios listos`);
  const known = await readProgress(options.progressPath);
  const engine = await createStockfishEngine(options.engine);
  const resumed = known.size > 0 ? ` · ${known.size} posiciones ya analizadas` : '';
  console.log(`Motor: ${engine.name} · ${options.engine.threads} hilo(s) · ${options.nodes} nodos por posición${resumed}\n`);
  try {
    await analyse(engine, options, [...catalog, ...library], known);
  } finally {
    await engine.dispose();
  }
}

/** Las líneas de los repertorios listos que empiezan en la posición inicial, como las del catálogo. */
async function libraryLines(indexPath: string): Promise<Line[]> {
  const library = new FetchRepertoireLibrary(pathToFileURL(indexPath).href, readLocalFile);
  const parser = new PgnRepertoireParser();
  const start = positionKey(STANDARD_START_FEN);
  const repertoires = await Promise.all((await library.list()).map(async (entry) => parser.parse(await library.pgnOf(entry.id))));
  return repertoires.filter((repertoire) => positionKey(repertoire.startFen) === start).flatMap((repertoire) => repertoire.lines);
}

async function analyse(engine: ChessEngine, options: OpeningAnalysisOptions, lines: readonly Line[], known: ReadonlyMap<string, AnalyzedPosition>): Promise<void> {
  await mkdir(dirname(options.progressPath), { recursive: true });
  const cancellation = new ProcessCancellation(() => {
    console.log('\nDeteniendo: termino la posición en curso…');
  });
  try {
    const analysis = new AnalyzeOpeningCatalog(engine, new ChessJsPositionFactory(), options.settings);
    const positions = await analysis.execute({ lines, known, observer: new ProgressFile(options.progressPath), cancellation });
    await mkdir(dirname(options.outputPath), { recursive: true });
    await writeFile(options.outputPath, serializeOpeningAnalysis({ engine: engine.name, limit: `${options.nodes} nodos`, positions }), 'utf8');
    console.log(`\n${positions.length} posiciones analizadas en ${options.outputPath}`);
  } catch (error) {
    if (!(error instanceof OperationCancelledError)) throw error;
    console.log(`Detenido. Lo analizado está en ${options.progressPath}: vuelve a lanzar el comando para seguir.`);
  } finally {
    cancellation.dispose();
  }
}

/** Lo ya analizado; una última línea a medio escribir (si se cortó la luz) simplemente se repite. */
async function readProgress(path: string): Promise<Map<string, AnalyzedPosition>> {
  const text = await readFile(path, 'utf8').catch((error: unknown) => {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return '';
    throw error;
  });
  const positions = text.split('\n').flatMap((line) => {
    const position = parseLine(line);
    return position === undefined ? [] : [position];
  });
  return new Map(positions.map((position) => [position.key, position]));
}

function parseLine(line: string): AnalyzedPosition | undefined {
  try {
    return decodeAnalyzedPosition(JSON.parse(line));
  } catch {
    return undefined;
  }
}

/** Guarda cada posición en el archivo de avance y cuenta cuánto falta. */
class ProgressFile implements CatalogAnalysisObserver {
  private readonly startedAt = Date.now();
  private analyzedNow = 0;

  constructor(private readonly path: string) {}

  async analyzed(position: AnalyzedPosition, { done, total }: CatalogAnalysisProgress): Promise<void> {
    await appendFile(this.path, `${encodeAnalyzedPosition(position)}\n`, 'utf8');
    this.analyzedNow++;
    if (this.analyzedNow % REPORT_EVERY === 0 || done === total) console.log(this.report(done, total));
  }

  private report(done: number, total: number): string {
    const minutes = (Date.now() - this.startedAt) / 60_000;
    const remaining = ((total - done) * minutes) / this.analyzedNow;
    return `${done} de ${total} posiciones · ${minutes.toFixed(1)} min · faltan unos ${Math.ceil(remaining)} min`;
  }
}

runCli(() => main(process.argv.slice(2)), (text) => {
  console.error(text);
});
