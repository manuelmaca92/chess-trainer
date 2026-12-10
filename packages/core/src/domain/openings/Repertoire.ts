import type { Color } from '../chess/Color';
import type { Fen } from '../chess/Fen';
import type { UciMove } from '../chess/UciMove';
import { createStableId } from '../shared/stableId';

/** FEN de la posición inicial; casi todos los repertorios empiezan aquí. */
export const STANDARD_START_FEN: Fen = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

/** Una línea del repertorio: jugadas de ambos bandos desde la posición inicial del repertorio. */
export type RepertoireLine = readonly UciMove[];

/**
 * Repertorio de aperturas: las jugadas que el jugador quiere hacer con un color y las respuestas
 * del rival que espera. En cada posición donde le toca al jugador hay una sola jugada "suya".
 */
export interface Repertoire {
  readonly id: string;
  readonly name: string;
  /** El color con el que juega el usuario. */
  readonly color: Color;
  readonly startFen: Fen;
  readonly lines: readonly RepertoireLine[];
  readonly createdAt: string;
}

/** Lo necesario para crear un repertorio; el id y la fecha los pone el caso de uso. */
export interface RepertoireDraft {
  readonly name: string;
  readonly color: Color;
  readonly startFen: Fen;
  readonly lines: readonly RepertoireLine[];
}

/**
 * Identifica una posición sin los contadores de jugadas: así, dos órdenes de jugadas que llegan
 * a la misma posición (una transposición) comparten la misma tarjeta de repaso.
 */
export function positionKey(fen: Fen): string {
  return fen.trim().split(/\s+/).slice(0, 4).join(' ');
}

/** Id determinista: importar dos veces el mismo contenido no duplica el repertorio ni pierde el progreso. */
export function repertoireIdOf(draft: Omit<RepertoireDraft, 'name'>): string {
  const lines = draft.lines.map((line) => line.join(' ')).join('|');
  return createStableId(`${draft.color}|${positionKey(draft.startFen)}|${lines}`);
}
