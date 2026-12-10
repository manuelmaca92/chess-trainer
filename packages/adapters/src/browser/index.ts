// Adaptadores que solo funcionan en el navegador.
export { DEFAULT_DATABASE_NAME, openChessTrainerDatabase } from './ChessTrainerDatabase';
export { IndexedDbOpeningsRepository, type KeyRangeFactory } from './IndexedDbOpeningsRepository';
export { IndexedDbTrainingRepository } from './IndexedDbTrainingRepository';
export { WebWorkerUciTransport } from './WebWorkerUciTransport';
export { IndexedDbGamesRepository } from './IndexedDbGamesRepository';
export { WorkerEngineLauncher } from './WorkerEngineLauncher';
