import type { PuzzleAttempt, TrainingProfile } from '@chess-trainer/core';
import { IDBFactory as FakeIndexedDb } from 'fake-indexeddb';
import { describe, expect, it } from 'vitest';
import { IndexedDbTrainingRepository } from '../../src/browser/index';

const PROFILE: TrainingProfile = {
  rating: { rating: 1500, deviation: 350, volatility: 0.06 },
  createdAt: '2026-12-10T12:00:00.000Z',
};

function attempt(puzzleId: string, ratingAfter: number): PuzzleAttempt {
  return {
    puzzleId,
    solved: true,
    rated: true,
    attemptedAt: '2026-12-10T12:05:00.000Z',
    puzzleRating: 1400,
    themes: ['mate'],
    ratingBefore: 1500,
    ratingAfter,
  };
}

function openFresh(factory: IDBFactory = new FakeIndexedDb()): Promise<IndexedDbTrainingRepository> {
  return IndexedDbTrainingRepository.open('prueba', factory);
}

describe('IndexedDbTrainingRepository', () => {
  it('empieza vacío', async () => {
    const repository = await openFresh();

    expect(await repository.loadProfile()).toBeUndefined();
    expect(await repository.listAttempts()).toEqual([]);
  });

  it('guarda el intento y el perfil juntos, y los conserva al volver a abrir', async () => {
    const factory = new FakeIndexedDb();
    const repository = await openFresh(factory);
    await repository.saveProfile(PROFILE);
    const updated = { ...PROFILE, rating: { ...PROFILE.rating, rating: 1580 } };

    await repository.recordAttempt(attempt('a', 1580), updated);
    await repository.recordAttempt(attempt('b', 1620), { ...updated, rating: { ...updated.rating, rating: 1620 } });
    repository.close();
    const reopened = await openFresh(factory);

    expect((await reopened.loadProfile())?.rating.rating).toBe(1620);
    expect((await reopened.listAttempts()).map((saved) => saved.puzzleId)).toEqual(['a', 'b']);
  });
});
