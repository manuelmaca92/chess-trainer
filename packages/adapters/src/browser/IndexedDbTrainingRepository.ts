import type { PuzzleAttempt, TrainingProfile, TrainingRepository } from '@chess-trainer/core';
import { DEFAULT_DATABASE_NAME, STORES, completion, openChessTrainerDatabase, requestResult } from './ChessTrainerDatabase';

const PROFILE_KEY = 'current';

/**
 * Progreso de los puzzles en IndexedDB, el almacenamiento propio de las PWA: funciona sin conexión
 * y sobrevive a cerrar la app. Los intentos usan claves autoincrementales, así se leen en orden.
 */
export class IndexedDbTrainingRepository implements TrainingRepository {
  constructor(private readonly database: IDBDatabase) {}

  static async open(name = DEFAULT_DATABASE_NAME, factory: IDBFactory = indexedDB): Promise<IndexedDbTrainingRepository> {
    return new IndexedDbTrainingRepository(await openChessTrainerDatabase(name, factory));
  }

  async loadProfile(): Promise<TrainingProfile | undefined> {
    const store = this.database.transaction(STORES.profile, 'readonly').objectStore(STORES.profile);
    // Los datos los escribe esta misma clase, por eso se confía en su forma.
    return (await requestResult(store.get(PROFILE_KEY))) as TrainingProfile | undefined;
  }

  saveProfile(profile: TrainingProfile): Promise<void> {
    const transaction = this.database.transaction(STORES.profile, 'readwrite');
    transaction.objectStore(STORES.profile).put(profile, PROFILE_KEY);
    return completion(transaction);
  }

  recordAttempt(attempt: PuzzleAttempt, profile: TrainingProfile): Promise<void> {
    const transaction = this.database.transaction([STORES.attempts, STORES.profile], 'readwrite');
    transaction.objectStore(STORES.attempts).add(attempt);
    transaction.objectStore(STORES.profile).put(profile, PROFILE_KEY);
    return completion(transaction);
  }

  async listAttempts(): Promise<readonly PuzzleAttempt[]> {
    const store = this.database.transaction(STORES.attempts, 'readonly').objectStore(STORES.attempts);
    return (await requestResult(store.getAll())) as PuzzleAttempt[];
  }

  close(): void {
    this.database.close();
  }
}
