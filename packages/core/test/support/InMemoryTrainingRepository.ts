import type { PuzzleAttempt, TrainingProfile, TrainingRepository } from '../../src/index';

/** Repositorio en memoria para probar los casos de uso sin IndexedDB. */
export class InMemoryTrainingRepository implements TrainingRepository {
  profile: TrainingProfile | undefined;
  readonly attempts: PuzzleAttempt[] = [];

  loadProfile(): Promise<TrainingProfile | undefined> {
    return Promise.resolve(this.profile);
  }

  saveProfile(profile: TrainingProfile): Promise<void> {
    this.profile = profile;
    return Promise.resolve();
  }

  recordAttempt(attempt: PuzzleAttempt, profile: TrainingProfile): Promise<void> {
    this.attempts.push(attempt);
    this.profile = profile;
    return Promise.resolve();
  }

  listAttempts(): Promise<readonly PuzzleAttempt[]> {
    return Promise.resolve([...this.attempts]);
  }
}
