export const DEFAULT_DATABASE_NAME = 'chess-trainer';

/** Versión del esquema. Cada versión nueva añade su migración; nunca se edita una anterior. */
const SCHEMA_VERSION = 3;

export const STORES = {
  profile: 'profile',
  attempts: 'attempts',
  repertoires: 'repertoires',
  progress: 'progress',
  gameAccount: 'gameAccount',
  games: 'games',
  analyses: 'analyses',
  ownPuzzles: 'ownPuzzles',
} as const;

type Migration = (database: IDBDatabase) => void;

const MIGRATIONS: readonly Migration[] = [
  // v1 (fase 2): perfil de rating e historial de puzzles.
  (database) => {
    database.createObjectStore(STORES.profile);
    database.createObjectStore(STORES.attempts, { autoIncrement: true });
  },
  // v2 (fase 3): repertorios de aperturas y el progreso de repaso de cada jugada.
  (database) => {
    database.createObjectStore(STORES.repertoires, { keyPath: 'id' });
    database.createObjectStore(STORES.progress, { keyPath: ['repertoireId', 'key'] });
  },
  // v3 (fase 4): tu cuenta de Chess.com, tus partidas, sus análisis y los puzzles que salieron de ellas.
  (database) => {
    database.createObjectStore(STORES.gameAccount);
    database.createObjectStore(STORES.games, { keyPath: 'id' });
    database.createObjectStore(STORES.analyses, { keyPath: 'gameId' });
    database.createObjectStore(STORES.ownPuzzles, { keyPath: 'id' });
  },
];

/**
 * Abre la base de datos de la app y aplica las migraciones pendientes: quien ya usaba la versión
 * anterior conserva su rating y su historial al actualizar.
 */
export async function openChessTrainerDatabase(name = DEFAULT_DATABASE_NAME, factory: IDBFactory = indexedDB): Promise<IDBDatabase> {
  const request = factory.open(name, SCHEMA_VERSION);
  request.onupgradeneeded = (event) => {
    for (const migrate of MIGRATIONS.slice(event.oldVersion)) migrate(request.result);
  };
  return requestResult(request);
}

export function requestResult<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => {
      resolve(request.result);
    };
    request.onerror = () => {
      reject(request.error ?? new Error('Error de IndexedDB'));
    };
  });
}

/** Una transacción solo está guardada cuando termina; si falla una parte, se deshace entera. */
export function completion(transaction: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    transaction.oncomplete = () => {
      resolve();
    };
    transaction.onerror = () => {
      reject(transaction.error ?? new Error('Error de IndexedDB'));
    };
    transaction.onabort = () => {
      reject(transaction.error ?? new Error('Se canceló la transacción de IndexedDB'));
    };
  });
}
