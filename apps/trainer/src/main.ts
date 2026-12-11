import 'chessground/assets/chessground.base.css';
import 'chessground/assets/chessground.brown.css';
import 'chessground/assets/chessground.cburnett.css';
import './ui/style.css';
import './ui/games.css';
import './ui/openings.css';
import {
  ChessComGameArchive,
  ChessJsPositionFactory,
  FetchOpeningAnalysis,
  FetchOpeningCatalog,
  FetchPuzzleCatalog,
  FetchRepertoireLibrary,
  PgnRepertoireParser,
} from '@chess-trainer/adapters';
import {
  IndexedDbGamesRepository,
  IndexedDbOpeningsRepository,
  IndexedDbTrainingRepository,
  WorkerEngineLauncher,
  openChessTrainerDatabase,
} from '@chess-trainer/adapters/browser';
import {
  CompositePuzzleCatalog,
  LiveEvaluation,
  createGameInsights,
  createOpeningsTrainer,
  createTraining,
  type GameInsights,
  type OpeningsTrainer,
} from '@chess-trainer/core';
import { GamesPresenter } from './games/GamesPresenter';
import { LineDrillPresenter } from './openings/LineDrillPresenter';
import { OpeningExplorerPresenter } from './openings/OpeningExplorerPresenter';
import { RepertoireLinesPresenter } from './openings/RepertoireLinesPresenter';
import { RepertoireListPresenter } from './openings/RepertoireListPresenter';
import { registerServiceWorker } from './pwa/registerServiceWorker';
import { SoundingBoard } from './sound/SoundingBoard';
import { TrainerPresenter } from './training/TrainerPresenter';
import { AudioSampleBank } from './ui/AudioSampleBank';
import { ChessgroundBoard } from './ui/ChessgroundBoard';
import { DomGamesView } from './ui/DomGamesView';
import { DomLineDrillView } from './ui/DomLineDrillView';
import { DomOpeningExplorerView } from './ui/DomOpeningExplorerView';
import { DomRepertoireLinesView } from './ui/DomRepertoireLinesView';
import { DomRepertoireListView } from './ui/DomRepertoireListView';
import { DomTrainerView } from './ui/DomTrainerView';
import { element } from './ui/dom';
import { LocalStorageSoundPreference } from './ui/LocalStorageSoundPreference';
import { OpeningsScreens } from './ui/OpeningsScreens';
import { PageNavigation } from './ui/PageNavigation';
import { PromotionPicker } from './ui/PromotionPicker';
import { SampledMoveSounds } from './ui/SampledMoveSounds';
import { ScreenWakeLock } from './ui/ScreenWakeLock';
import { SoundToggle } from './ui/SoundToggle';

// Raíz de composición: aquí, y solo aquí, se eligen las implementaciones concretas de cada puerto.

const clock = { now: (): Date => new Date() };
const positions = new ChessJsPositionFactory();
const pause = (milliseconds: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, milliseconds));
const assetUrl = (path: string): string => new URL(path, document.baseURI).href;
/** Stockfish para el celular: arranca en un Web Worker solo cuando hace falta analizar. */
const engineLauncher = (): WorkerEngineLauncher => new WorkerEngineLauncher(assetUrl('engine/stockfish-lite-single.js'));
const soundPreference = new LocalStorageSoundPreference();
const soundSamples = new AudioSampleBank((sample) => assetUrl(`sounds/${sample}.wav`));
const sounds = new SampledMoveSounds(soundPreference, soundSamples);

/** Tablero de chessground que además suena al mover las piezas. */
function boardIn(id: string, promotions: PromotionPicker): SoundingBoard {
  return new SoundingBoard(new ChessgroundBoard(element(id, HTMLDivElement), promotions), positions, sounds);
}

interface Stores {
  readonly database: IDBDatabase;
  readonly openings: IndexedDbOpeningsRepository;
  readonly games: IndexedDbGamesRepository;
}

function createInsights(stores: Stores): GameInsights {
  return createGameInsights({
    archive: new ChessComGameArchive(),
    games: stores.games,
    repertoires: stores.openings,
    launcher: engineLauncher(),
    positions,
    clock,
  });
}

/** Los puzzles incluidos en la app más los de tus partidas, eligiendo según tus debilidades. */
function startPuzzles(stores: Stores, insights: GameInsights, view: DomTrainerView, promotions: PromotionPicker): Promise<void> {
  const training = createTraining({
    catalog: new CompositePuzzleCatalog([new FetchPuzzleCatalog(assetUrl('puzzles.json')), stores.games]),
    repository: new IndexedDbTrainingRepository(stores.database),
    clock,
    random: { next: () => Math.random() },
    focus: insights.focus,
  });
  const board = boardIn('board', promotions);
  return new TrainerPresenter({ training, positions, view, board, pause }).start();
}

function openingsTrainerFor(repository: IndexedDbOpeningsRepository): OpeningsTrainer {
  return createOpeningsTrainer({
    repertoires: repository,
    reviews: repository,
    parser: new PgnRepertoireParser(),
    library: new FetchRepertoireLibrary(assetUrl('repertoires/index.json')),
    catalog: new FetchOpeningCatalog(assetUrl('openings.json')),
    analysis: new FetchOpeningAnalysis(assetUrl('openings-analysis.json')),
    positions,
    clock,
  });
}

/** La práctica y las líneas de un repertorio se llaman entre sí: examinarse de una línea y volver a ellas. */
function startPractice(trainer: OpeningsTrainer, screens: OpeningsScreens, board: SoundingBoard, showList: () => void) {
  const drill = new LineDrillPresenter({
    trainer,
    view: new DomLineDrillView(screens),
    board,
    pause,
    onClose: (id, session) => {
      if (session === 'exam') void lines.open(id);
      else showList();
    },
    evaluator: new LiveEvaluation(engineLauncher(), positions),
  });
  const lines = new RepertoireLinesPresenter({
    trainer,
    view: new DomRepertoireLinesView(screens),
    onExam: (id, lineIndex) => void drill.exam(id, lineIndex),
    onClose: showList,
  });
  drill.start();
  lines.start();
  return { drill, lines };
}

function startOpenings(repository: IndexedDbOpeningsRepository, promotions: PromotionPicker): Promise<void> {
  const trainer = openingsTrainerFor(repository);
  const screens = new OpeningsScreens({
    list: element('repertoire-list', HTMLElement),
    detail: element('opening-detail', HTMLElement),
    lines: element('repertoire-lines', HTMLElement),
    drill: element('line-drill', HTMLElement),
  });
  const showList = (): void => void list.show();
  const { drill, lines } = startPractice(trainer, screens, boardIn('opening-board', promotions), showList);
  const list = new RepertoireListPresenter({
    trainer,
    view: new DomRepertoireListView(screens),
    onTrain: (id) => void drill.open(id),
    onShowLines: (id) => void lines.open(id),
  });
  const explorer = new OpeningExplorerPresenter({
    trainer,
    positions,
    view: new DomOpeningExplorerView(screens),
    onTrain: (id) => void drill.open(id),
    onClose: showList,
  });
  return Promise.all([list.start(), explorer.start()]).then(() => undefined);
}

function startGames(insights: GameInsights): Promise<void> {
  return new GamesPresenter({ insights, view: new DomGamesView(), keepAwake: new ScreenWakeLock() }).start();
}

async function main(): Promise<void> {
  new PageNavigation(
    {
      puzzles: { tab: element('tab-puzzles', HTMLAnchorElement), page: element('page-puzzles', HTMLElement) },
      aperturas: { tab: element('tab-openings', HTMLAnchorElement), page: element('page-openings', HTMLElement) },
      'mi-juego': { tab: element('tab-games', HTMLAnchorElement), page: element('page-games', HTMLElement) },
    },
    'puzzles',
  ).start();
  soundSamples.prefetch();
  sounds.unlockWith(document);
  new SoundToggle(element('sound-toggle', HTMLButtonElement), soundPreference).start();
  const puzzleView = new DomTrainerView();
  try {
    const database = await openChessTrainerDatabase();
    const stores = { database, openings: new IndexedDbOpeningsRepository(database), games: new IndexedDbGamesRepository(database) };
    const insights = createInsights(stores);
    const promotions = new PromotionPicker(element('promotion', HTMLDialogElement));
    await Promise.all([startPuzzles(stores, insights, puzzleView, promotions), startOpenings(stores.openings, promotions), startGames(insights)]);
  } catch (error) {
    puzzleView.showStatus({ kind: 'error', message: error instanceof Error ? error.message : String(error) });
  }
}

registerServiceWorker();
void main();
