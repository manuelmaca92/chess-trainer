import type { CardProgress, Repertoire, RepertoireRepository, ReviewRepository } from '@chess-trainer/core';
import { STORES, completion, requestResult } from './ChessTrainerDatabase';

/** Crea rangos de claves; se inyecta para poder probar el repositorio fuera del navegador. */
export type KeyRangeFactory = Pick<typeof IDBKeyRange, 'bound'>;

/** Mayor que cualquier texto de una posición (FEN), para cerrar el rango de claves de un repertorio. */
const LAST_TEXT_KEY = String.fromCharCode(0xffff);

/**
 * Repertorios y progreso de repaso en IndexedDB. El progreso usa la clave compuesta
 * [repertorio, posición], así se lee o se borra todo el de un repertorio con un rango.
 */
export class IndexedDbOpeningsRepository implements RepertoireRepository, ReviewRepository {
  constructor(
    private readonly database: IDBDatabase,
    private readonly keyRanges: KeyRangeFactory = IDBKeyRange,
  ) {}

  async list(): Promise<readonly Repertoire[]> {
    const store = this.database.transaction(STORES.repertoires, 'readonly').objectStore(STORES.repertoires);
    // Los datos los escribe esta misma clase, por eso se confía en su forma.
    const all = (await requestResult(store.getAll())) as Repertoire[];
    return all.sort((first, second) => first.createdAt.localeCompare(second.createdAt));
  }

  async get(id: string): Promise<Repertoire | undefined> {
    const store = this.database.transaction(STORES.repertoires, 'readonly').objectStore(STORES.repertoires);
    return (await requestResult(store.get(id))) as Repertoire | undefined;
  }

  save(repertoire: Repertoire): Promise<void> {
    const transaction = this.database.transaction(STORES.repertoires, 'readwrite');
    transaction.objectStore(STORES.repertoires).put(repertoire);
    return completion(transaction);
  }

  remove(id: string): Promise<void> {
    const transaction = this.database.transaction([STORES.repertoires, STORES.progress], 'readwrite');
    transaction.objectStore(STORES.repertoires).delete(id);
    transaction.objectStore(STORES.progress).delete(this.rangeOf(id));
    return completion(transaction);
  }

  async progressOf(repertoireId: string): Promise<readonly CardProgress[]> {
    const store = this.database.transaction(STORES.progress, 'readonly').objectStore(STORES.progress);
    return (await requestResult(store.getAll(this.rangeOf(repertoireId)))) as CardProgress[];
  }

  saveProgress(entries: readonly CardProgress[]): Promise<void> {
    const transaction = this.database.transaction(STORES.progress, 'readwrite');
    const store = transaction.objectStore(STORES.progress);
    for (const entry of entries) store.put(entry);
    return completion(transaction);
  }

  /** Todas las claves [repertorio, posición] de un repertorio: las posiciones son texto, así que caben en este rango. */
  private rangeOf(repertoireId: string): IDBKeyRange {
    return this.keyRanges.bound([repertoireId, ''], [repertoireId, LAST_TEXT_KEY]);
  }
}
