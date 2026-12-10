import { toUciMove, type GameAnalysis, type PlayerGame, type Puzzle } from '@chess-trainer/core';
import { IDBFactory as FakeIndexedDb } from 'fake-indexeddb';
import { describe, expect, it } from 'vitest';
import { IndexedDbGamesRepository, openChessTrainerDatabase } from '../../src/browser/index';

function game(id: string, playedAt: string): PlayerGame {
  return {
    id,
    url: `https://www.chess.com/game/live/${id}`,
    playedAt,
    timeClass: 'blitz',
    timeControl: { baseSeconds: 180, incrementSeconds: 0 },
    rated: true,
    userColor: 'white',
    userRating: 1200,
    opponent: { name: 'rival', rating: 1210 },
    result: 'win',
    ending: 'resignation',
    opening: { family: 'Italian Game' },
    initialFen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
    moves: [toUciMove('e2e4')],
    clocks: [179],
  };
}

function analysis(gameId: string, puzzleIds: string[]): GameAnalysis {
  return { gameId, analyzedAt: '2026-12-10T12:00:00.000Z', evaluations: [{ score: { cp: 20 }, material: 62 }], puzzleIds };
}

function puzzle(id: string): Puzzle {
  return { id, fen: 'x', moves: [toUciMove('e2e4'), toUciMove('e7e5')], rating: 1300, themes: ['short'], source: { gameId: 'a', ply: 10 } };
}

async function openRepository(): Promise<IndexedDbGamesRepository> {
  return new IndexedDbGamesRepository(await openChessTrainerDatabase('prueba', new FakeIndexedDb()));
}

describe('IndexedDbGamesRepository', () => {
  it('guarda la cuenta, las partidas (más recientes primero), los análisis y los puzzles propios', async () => {
    const repository = await openRepository();
    await repository.saveAccount({ username: 'jugador', importedAt: '2026-12-10T12:00:00.000Z' });
    await repository.saveGames([game('a', '2026-12-01T10:00:00.000Z'), game('b', '2026-12-02T10:00:00.000Z')]);
    await repository.saveAnalysis(analysis('a', ['p1']), [puzzle('p1')]);

    expect(await repository.account()).toEqual({ username: 'jugador', importedAt: '2026-12-10T12:00:00.000Z' });
    expect((await repository.listGames()).map((saved) => saved.id)).toEqual(['b', 'a']);
    expect(await repository.listAnalyses()).toEqual([analysis('a', ['p1'])]);
    expect((await repository.load()).map((saved) => saved.id)).toEqual(['p1']);
  });

  it('cambiar de cuenta borra las partidas, los análisis y los puzzles de la anterior', async () => {
    const repository = await openRepository();
    await repository.saveGames([game('a', '2026-12-01T10:00:00.000Z')]);
    await repository.saveAnalysis(analysis('a', ['p1']), [puzzle('p1')]);

    await repository.replaceAccount({ username: 'otra', importedAt: '2026-12-10T13:00:00.000Z' });

    expect((await repository.account())?.username).toBe('otra');
    expect([await repository.listGames(), await repository.listAnalyses(), await repository.load()]).toEqual([[], [], []]);
  });
});
