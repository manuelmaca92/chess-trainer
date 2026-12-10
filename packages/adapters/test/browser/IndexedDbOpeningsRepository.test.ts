import { toUciMove, type CardProgress, type Repertoire } from '@chess-trainer/core';
import { IDBFactory as FakeIndexedDb, IDBKeyRange as FakeKeyRange } from 'fake-indexeddb';
import { describe, expect, it } from 'vitest';
import { IndexedDbOpeningsRepository, IndexedDbTrainingRepository, openChessTrainerDatabase } from '../../src/browser/index';

function repertoire(id: string, createdAt: string): Repertoire {
  return {
    id,
    name: `Repertorio ${id}`,
    color: 'white',
    startFen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
    lines: [[toUciMove('d2d4'), toUciMove('d7d5'), toUciMove('c1f4')]],
    createdAt,
  };
}

function progress(repertoireId: string, key: string): CardProgress {
  return {
    repertoireId,
    key,
    schedule: { step: 0, dueAt: '2026-12-10T16:00:00.000Z', introducedAt: '2026-12-10T12:00:00.000Z', reviews: 0, lapses: 0 },
  };
}

async function openRepository(factory: IDBFactory = new FakeIndexedDb()): Promise<IndexedDbOpeningsRepository> {
  return new IndexedDbOpeningsRepository(await openChessTrainerDatabase('prueba', factory), FakeKeyRange);
}

describe('IndexedDbOpeningsRepository', () => {
  it('guarda los repertorios y los lista del más antiguo al más reciente', async () => {
    const repository = await openRepository();
    await repository.save(repertoire('b', '2026-12-10T13:00:00.000Z'));
    await repository.save(repertoire('a', '2026-12-10T12:00:00.000Z'));

    expect((await repository.list()).map((saved) => saved.id)).toEqual(['a', 'b']);
    expect((await repository.get('b'))?.lines).toEqual([['d2d4', 'd7d5', 'c1f4']]);
    expect(await repository.get('no-existe')).toBeUndefined();
  });

  it('el progreso se guarda por repertorio y posición, y se actualiza en su sitio', async () => {
    const repository = await openRepository();
    await repository.saveProgress([progress('a', 'k1'), progress('a', 'k2'), progress('b', 'k1')]);
    await repository.saveProgress([{ ...progress('a', 'k1'), schedule: { ...progress('a', 'k1').schedule, step: 3 } }]);

    const saved = await repository.progressOf('a');

    expect(saved.map((entry) => [entry.key, entry.schedule.step])).toEqual([
      ['k1', 3],
      ['k2', 0],
    ]);
  });

  it('borrar un repertorio borra su progreso y no toca el de los demás', async () => {
    const repository = await openRepository();
    await repository.save(repertoire('a', '2026-12-10T12:00:00.000Z'));
    await repository.save(repertoire('b', '2026-12-10T13:00:00.000Z'));
    await repository.saveProgress([progress('a', 'k1'), progress('b', 'k1')]);

    await repository.remove('a');

    expect((await repository.list()).map((saved) => saved.id)).toEqual(['b']);
    expect(await repository.progressOf('a')).toEqual([]);
    expect(await repository.progressOf('b')).toHaveLength(1);
  });
});

describe('Migración de la base de datos', () => {
  it('quien venía de la versión 1 conserva su rating y su historial', async () => {
    const factory = new FakeIndexedDb();
    await createVersionOne(factory);

    const database = await openChessTrainerDatabase('prueba', factory);
    const training = new IndexedDbTrainingRepository(database);
    const openings = new IndexedDbOpeningsRepository(database, FakeKeyRange);

    expect((await training.loadProfile())?.rating.rating).toBe(1234);
    expect(await training.listAttempts()).toHaveLength(1);
    expect(await openings.list()).toEqual([]);
  });
});

/** Crea la base de datos tal como la dejaba la fase 2, con datos dentro. */
function createVersionOne(factory: IDBFactory): Promise<void> {
  return new Promise((resolve, reject) => {
    const request = factory.open('prueba', 1);
    request.onupgradeneeded = () => {
      const database = request.result;
      database.createObjectStore('profile').put({ rating: { rating: 1234, deviation: 80, volatility: 0.06 }, createdAt: 'x' }, 'current');
      database.createObjectStore('attempts', { autoIncrement: true }).add({ puzzleId: 'p1', solved: true });
    };
    request.onsuccess = () => {
      request.result.close();
      resolve();
    };
    request.onerror = () => {
      reject(request.error ?? new Error('No se pudo crear la versión 1'));
    };
  });
}
