import 'chessground/assets/chessground.base.css';
import 'chessground/assets/chessground.brown.css';
import 'chessground/assets/chessground.cburnett.css';
import './ui/style.css';
import './ui/games.css';
import {
  ChessComGameArchive,
  ChessJsPositionFactory,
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
import { CompositePuzzleCatalog, createGameInsights, createOpeningsTrainer, createTraining, type GameInsights } from '@chess-trainer/core';
import { GamesPresenter } from './games/GamesPresenter';
import { LineDrillPresenter } from './openings/LineDrillPresenter';
import { RepertoireListPresenter } from './openings/RepertoireListPresenter';
import { registerServiceWorker } from './pwa/registerServiceWorker';
import { TrainerPresenter } from './training/TrainerPresenter';
import { ChessgroundBoard } from './ui/ChessgroundBoard';
import { DomGamesView } from './ui/DomGamesView';
import { DomLineDrillView } from './ui/DomLineDrillView';
import { DomRepertoireListView } from './ui/DomRepertoireListView';
import { DomTrainerView } from './ui/DomTrainerView';
import { element } from './ui/dom';
import { OpeningsScreens } from './ui/OpeningsScreens';
import { PageNavigation } from './ui/PageNavigation';
import { PromotionPicker } from './ui/PromotionPicker';
import { ScreenWakeLock } from './ui/ScreenWakeLock';

// Raíz de composición: aquí, y solo aquí, se eligen las implementaciones concretas de cada puerto.

const clock = { now: (): Date => new Date() };
const positions = new ChessJsPositionFactory();
const pause = (milliseconds: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, milliseconds));
const assetUrl = (path: string): string => new URL(path, document.baseURI).href;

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
    launcher: new WorkerEngineLauncher(assetUrl('engine/stockfish-lite-single.js')),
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
  const board = new ChessgroundBoard(element('board', HTMLDivElement), promotions);
  return new TrainerPresenter({ training, positions, view, board, pause }).start();
}

function startOpenings(repository: IndexedDbOpeningsRepository, promotions: PromotionPicker): Promise<void> {
  const trainer = createOpeningsTrainer({
    repertoires: repository,
    reviews: repository,
    parser: new PgnRepertoireParser(),
    library: new FetchRepertoireLibrary(assetUrl('repertoires/index.json')),
    positions,
    clock,
  });
  const screens = new OpeningsScreens({ list: element('repertoire-list', HTMLElement), drill: element('line-drill', HTMLElement) });
  const board = new ChessgroundBoard(element('opening-board', HTMLDivElement), promotions);
  const drill = new LineDrillPresenter({ trainer, view: new DomLineDrillView(screens), board, pause, onClose: () => void list.show() });
  const list = new RepertoireListPresenter({ trainer, view: new DomRepertoireListView(screens), onTrain: (id) => void drill.open(id) });
  drill.start();
  return list.start();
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
