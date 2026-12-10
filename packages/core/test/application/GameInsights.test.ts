import { describe, expect, it } from 'vitest';
import {
  AnalyzeGames,
  BuildWeaknessProfile,
  DEFAULT_GAME_INSIGHT_SETTINGS,
  GameAnalyst,
  GamesTrainingFocus,
  ImportGames,
  InvalidUsernameError,
  NO_FOCUS,
  PlayerNotFoundError,
  Score,
  createGameInsights,
  toUciMove,
  type ChessPositionFactory,
  type EngineLauncher,
  type GameAnalysis,
  type GamesContext,
  type PlayerGame,
} from '../../src/index';
import { FakeArchive, InMemoryGameRepository, analysisOf, playerGame } from '../support/InMemoryGames';
import { InMemoryOpeningsRepository } from '../support/InMemoryOpenings';
import { MoveSetBoard, line } from '../support/MoveSetBoard';
import { ScriptedBoard } from '../support/ScriptedBoard';
import { ScriptedEngine, cp, line as engineLine, mate } from '../support/ScriptedEngine';

const NOW = new Date('2026-12-10T12:00:00.000Z');

function contextWith(games: InMemoryGameRepository, positions: ChessPositionFactory = new MoveSetBoard(), maxGames = 3): GamesContext {
  return { games, positions, clock: { now: () => NOW }, settings: { ...DEFAULT_GAME_INSIGHT_SETTINGS, maxGames } };
}

function gameAt(playedAt: string, overrides: Partial<PlayerGame> = {}): PlayerGame {
  return playerGame({ id: `partida-${playedAt}`, playedAt, ...overrides });
}

class CountingLauncher implements EngineLauncher {
  readonly engines: ScriptedEngine[] = [];

  constructor(private readonly create: () => ScriptedEngine = () => new ScriptedEngine()) {}

  launch(): Promise<ScriptedEngine> {
    const engine = this.create();
    this.engines.push(engine);
    return Promise.resolve(engine);
  }
}

describe('ImportGames', () => {
  const january = ['2026-01-04', '2026-01-03', '2026-01-02', '2026-01-01'].map((day) => gameAt(`${day}T10:00:00.000Z`));

  it('la primera vez trae hasta el máximo y guarda la cuenta', async () => {
    const games = new InMemoryGameRepository();
    const archive = new FakeArchive(new Map([['jugador', january]]));

    const summary = await new ImportGames(contextWith(games), archive).execute('  Jugador ');

    expect(summary).toEqual({ added: 3, total: 3 });
    expect(archive.requests).toEqual([{ username: 'Jugador', request: { maxGames: 3, after: undefined } }]);
    expect(games.current).toEqual({ username: 'Jugador', importedAt: NOW.toISOString() });
  });

  it('después trae solo lo nuevo de la misma cuenta', async () => {
    const games = new InMemoryGameRepository();
    const archive = new FakeArchive(new Map([['jugador', january]]));
    const importer = new ImportGames(contextWith(games), archive);
    await importer.execute('jugador');
    const newest = gameAt('2026-01-05T10:00:00.000Z');
    archive.gamesByUser.set('jugador', [newest, ...january]);

    const summary = await importer.execute('JUGADOR');

    expect(summary).toEqual({ added: 1, total: 3 });
    expect(archive.requests[1]?.request.after).toBe('2026-01-04T10:00:00.000Z');
    expect((await games.listGames())[0]?.id).toBe(newest.id);
  });

  it('al cambiar de cuenta borra lo de la anterior, pero solo si la nueva existe', async () => {
    const games = new InMemoryGameRepository();
    const other = gameAt('2026-02-01T10:00:00.000Z');
    const archive = new FakeArchive(new Map([['jugador', january], ['otra', [other]]]));
    const importer = new ImportGames(contextWith(games), archive);
    await importer.execute('jugador');
    await games.saveAnalysis(analysisOf(january[0] ?? other, [0]), []);

    await expect(importer.execute('no-existe')).rejects.toBeInstanceOf(PlayerNotFoundError);
    expect(games.games.size).toBe(3);

    await importer.execute('otra');
    expect([...games.games.keys()]).toEqual([other.id]);
    expect(games.analyses.size).toBe(0);
  });

  it('rechaza nombres que no pueden ser de Chess.com sin llamar a la API', async () => {
    const archive = new FakeArchive(new Map());

    await expect(new ImportGames(contextWith(new InMemoryGameRepository()), archive).execute('mi correo@x')).rejects.toBeInstanceOf(InvalidUsernameError);
    expect(archive.requests).toEqual([]);
  });
});

describe('GameAnalyst', () => {
  const AFTER = 'inicio e2e4 e7e5 g1f3 b8c6 f1c4 g8f6 f3g5';

  it('evalúa cada posición y convierte el error claro en un puzzle verificado', async () => {
    const board = new ScriptedBoard().define(`${AFTER} d8h4 g2g3 h4g3`, { checkmate: true });
    const engine = new ScriptedEngine()
      .respond(AFTER, [engineLine('d8h4 g2g3 h4g3', mate(2)), engineLine('a7a6', cp(0))])
      .respond(`${AFTER} d8h4`, [engineLine('g2g3', mate(-1))])
      .respond(`${AFTER} d8h4 g2g3`, [engineLine('h4g3', mate(1)), engineLine('h4h2', cp(300))]);
    const game = playerGame({ initialFen: 'inicio', moves: line('e2e4 e7e5 g1f3 b8c6 f1c4 g8f6 f3g5') });

    const { analysis, puzzles } = await new GameAnalyst(engine, contextWith(new InMemoryGameRepository(), board)).analyse(game, {
      isCancellationRequested: false,
    });

    expect(analysis.evaluations).toHaveLength(8);
    expect(analysis.evaluations[7]).toEqual({ score: { mate: 2 }, bestMove: 'd8h4', material: 0 });
    expect(analysis.evaluations[0]).toEqual({ score: { cp: 0 }, material: 0 });
    expect(puzzles).toHaveLength(1);
    expect(puzzles[0]).toMatchObject({ moves: ['f3g5', 'd8h4', 'g2g3', 'h4g3'], source: { gameId: game.id, ply: 6 } });
    expect(analysis.puzzleIds).toEqual([puzzles[0]?.id]);
  });
});

describe('AnalyzeGames', () => {
  async function withGames(count: number): Promise<InMemoryGameRepository> {
    const games = new InMemoryGameRepository();
    await games.saveGames(Array.from({ length: count }, (_, index) => gameAt(`2026-03-0${index + 1}T10:00:00.000Z`)));
    return games;
  }

  it('analiza las recientes de la más nueva a la más antigua y apaga el motor', async () => {
    const games = await withGames(4);
    const launcher = new CountingLauncher();
    const started: string[] = [];

    const summary = await new AnalyzeGames(contextWith(games), launcher).execute({ gameStarted: (game) => started.push(game.playedAt.slice(0, 10)) });

    expect(summary).toEqual({ analyzed: 3, puzzles: 0, remaining: 0, cancelled: false });
    expect(started).toEqual(['2026-03-04', '2026-03-03', '2026-03-02']);
    expect(launcher.engines).toHaveLength(1);
    expect(launcher.engines[0]?.disposed).toBe(true);
  });

  it('si se pausa, guarda lo terminado y después sigue donde quedó', async () => {
    const games = await withGames(3);
    const launcher = new CountingLauncher();
    const analyzer = new AnalyzeGames(contextWith(games), launcher);
    const token = { isCancellationRequested: false };

    const paused = await analyzer.execute({ gameAnalyzed: () => (token.isCancellationRequested = true) }, token);
    const resumed = await analyzer.execute();

    expect(paused).toEqual({ analyzed: 1, puzzles: 0, remaining: 2, cancelled: true });
    expect(launcher.engines[0]?.disposed).toBe(true);
    expect(resumed).toMatchObject({ analyzed: 2, remaining: 0 });
    expect(await analyzer.pending()).toEqual([]);
  });

  it('sin partidas pendientes no arranca el motor', async () => {
    const launcher = new CountingLauncher();

    const summary = await new AnalyzeGames(contextWith(new InMemoryGameRepository()), launcher).execute();

    expect(summary).toEqual({ analyzed: 0, puzzles: 0, remaining: 0, cancelled: false });
    expect(launcher.engines).toEqual([]);
  });
});

/** Una partida larga con blancas en la que fallas a menudo en el final (desde el ply 40). */
function endgameTrouble(): { game: PlayerGame; analysis: GameAnalysis } {
  const plies = 120;
  const game = playerGame({ moves: Array.from({ length: plies }, () => toUciMove('a2a3')) });
  const evaluations = Array.from({ length: plies + 1 }, (_, ply) => ({
    score: Score.centipawns(ply >= 41 && (ply - 41) % 4 === 0 ? 600 : 0).toRecord(),
    material: ply >= 40 ? 20 : 40,
  }));
  return { game, analysis: { gameId: game.id, analyzedAt: NOW.toISOString(), evaluations, puzzleIds: ['propio-1'] } };
}

describe('Perfil y foco de entrenamiento', () => {
  it('el perfil junta estadísticas, desvíos del repertorio y hallazgos', async () => {
    const games = new InMemoryGameRepository();
    const openings = new InMemoryOpeningsRepository();
    await openings.save({ id: 'londres', name: 'Londres', color: 'white', startFen: MoveSetBoard.START, lines: [line('d2d4 d7d5 c1f4')], createdAt: '' });
    const game = playerGame({ moves: line('d2d4 d7d5 g1f3 g8f6') });
    await games.saveGames([game]);
    await games.saveAnalysis(analysisOf(game, [0, 0, 0, 0, 0]), []);

    const profile = await new BuildWeaknessProfile(contextWith(games), openings).execute();

    expect(profile).toMatchObject({ games: 1, analyzedGames: 1 });
    expect(profile.deviations[0]?.deviation).toMatchObject({ repertoireName: 'Londres', played: 'g1f3', expected: 'c1f4' });
    expect(profile.findings.map((finding) => finding.kind)).toEqual(['repertoire-deviations']);
  });

  it('describe tus errores más caros con la posición y las jugadas en notación algebraica', async () => {
    const games = new InMemoryGameRepository();
    const game = playerGame({ moves: line('d2d4 d7d5 c1f4 g8f6') });
    await games.saveGames([game]);
    // Con la tercera jugada (c1f4) se pierde la partida; el motor prefería g1f3.
    const analysis = analysisOf(game, [0, 0, 0, 900, 0]);
    await games.saveAnalysis({ ...analysis, evaluations: analysis.evaluations.map((entry, ply) => (ply === 2 ? { ...entry, bestMove: toUciMove('g1f3') } : entry)) }, []);

    const profile = await new BuildWeaknessProfile(contextWith(games), new InMemoryOpeningsRepository()).execute();

    expect(profile.costliestMistakes).toEqual([
      expect.objectContaining({ gameId: game.id, moveNumber: 1, playedSan: 'c1f4', bestSan: 'g1f3', fen: 'd2d4/d7d5 w - - 0 1' }),
    ]);
  });

  it('el foco pide temas de la fase en la que más fallas y tus propios puzzles', async () => {
    const games = new InMemoryGameRepository();
    const focus = new GamesTrainingFocus(contextWith(games));
    expect(await focus.load()).toBe(NO_FOCUS);

    const { game, analysis } = endgameTrouble();
    await games.saveGames([game]);
    await games.saveAnalysis(analysis, []);

    const loaded = await focus.load();
    expect(loaded.themes).toEqual(['endgame']);
    expect([...loaded.ownPuzzleIds]).toEqual(['propio-1']);
  });

  it('la fachada resume el estado: partidas, analizadas, pendientes y puzzles propios', async () => {
    const games = new InMemoryGameRepository();
    const archive = new FakeArchive(new Map([['jugador', [gameAt('2026-04-02T10:00:00.000Z'), gameAt('2026-04-01T10:00:00.000Z')]]]));
    const insights = createGameInsights({
      archive,
      games,
      repertoires: new InMemoryOpeningsRepository(),
      launcher: new CountingLauncher(),
      positions: new MoveSetBoard(),
      clock: { now: () => NOW },
    });
    await insights.importGames('jugador');
    const [first] = await games.listGames();
    if (first) await games.saveAnalysis({ ...analysisOf(first, [0]), puzzleIds: ['a', 'b'] }, []);

    expect(await insights.status()).toEqual({
      account: { username: 'jugador', importedAt: NOW.toISOString() },
      games: 2,
      analyzed: 1,
      pending: 1,
      ownPuzzles: 2,
    });
  });
});
