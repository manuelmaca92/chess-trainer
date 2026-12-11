import { IllegalMoveError, type ChessPosition, type ChessPositionFactory } from '../chess/ChessPosition';
import type { UciMove } from '../chess/UciMove';
import { positionKey, type Repertoire, type RepertoireLine } from './Repertoire';

/** Una jugada de una línea, con la posición en la que se hace. */
export interface LinePly {
  readonly move: UciMove;
  readonly before: ChessPosition;
  readonly key: string;
  /** true si la jugada es del usuario (una tarjeta que repasar); false si es del rival. */
  readonly byUser: boolean;
}

export interface BookLine {
  readonly index: number;
  readonly plies: readonly LinePly[];
}

/** Claves de las jugadas tuyas de una línea, en orden. */
export function userKeysOf(line: BookLine): string[] {
  return line.plies.filter((ply) => ply.byUser).map((ply) => ply.key);
}

/** Dos líneas piden jugadas distintas en la misma posición: se conserva la primera y la otra línea se corta ahí. */
export interface RepertoireConflict {
  readonly key: string;
  readonly kept: UciMove;
  readonly ignored: UciMove;
}

export class InvalidRepertoireError extends Error {
  constructor(message: string, options?: { cause?: unknown }) {
    super(message, options);
    this.name = 'InvalidRepertoireError';
  }
}

/**
 * El repertorio "compilado": cada línea con sus posiciones y el mapa de tarjetas (posición → tu jugada).
 * Al compilar se corrigen los problemas habituales de un PGN real: líneas repetidas, líneas que terminan
 * con una jugada del rival (no hay nada que responder) y posiciones con dos jugadas tuyas distintas.
 */
export class RepertoireBook {
  private constructor(
    readonly repertoire: Repertoire,
    readonly lines: readonly BookLine[],
    readonly cards: ReadonlyMap<string, UciMove>,
    readonly conflicts: readonly RepertoireConflict[],
  ) {}

  static compile(repertoire: Repertoire, positions: ChessPositionFactory): RepertoireBook {
    const compiler = new BookCompiler(repertoire, positions);
    repertoire.lines.forEach((line, index) => {
      compiler.add(line, index);
    });
    return new RepertoireBook(repertoire, compiler.lines, compiler.cards, compiler.conflicts);
  }
}

class BookCompiler {
  readonly lines: BookLine[] = [];
  readonly cards = new Map<string, UciMove>();
  readonly conflicts: RepertoireConflict[] = [];
  /** Las jugadas de cada línea, en el mismo orden que `lines`. */
  private readonly signatures: string[] = [];

  constructor(
    private readonly repertoire: Repertoire,
    private readonly positions: ChessPositionFactory,
  ) {}

  add(line: RepertoireLine, index: number): void {
    const plies = upToLastUserMove(this.walk(line, index));
    const signature = plies.map((ply) => ply.move).join(' ');
    if (plies.length === 0 || this.isCovered(signature)) return;
    const extended = this.signatures.findIndex((known) => signature.startsWith(`${known} `));
    const at = extended >= 0 ? extended : this.lines.length;
    this.signatures[at] = signature;
    this.lines[at] = { index: at, plies };
  }

  /**
   * Una línea repetida, o que es el comienzo de otra ya incluida, no aporta nada que practicar. Al revés,
   * una línea que continúa otra ya incluida la reemplaza (arriba, en `add`).
   */
  private isCovered(signature: string): boolean {
    return this.signatures.some((known) => known === signature || known.startsWith(`${signature} `));
  }

  private walk(line: RepertoireLine, index: number): LinePly[] {
    const plies: LinePly[] = [];
    let position = this.positions.fromFen(this.repertoire.startFen);
    for (const move of line) {
      const ply = { move, before: position, key: positionKey(position.fen), byUser: position.sideToMove === this.repertoire.color };
      if (ply.byUser && !this.claim(ply)) break;
      plies.push(ply);
      position = playOrExplain(position, move, index);
    }
    return plies;
  }

  /** Registra la tarjeta; devuelve false si esa posición ya tenía otra jugada tuya. */
  private claim(ply: LinePly): boolean {
    const kept = this.cards.get(ply.key);
    if (kept === undefined) this.cards.set(ply.key, ply.move);
    if (kept === undefined || kept === ply.move) return true;
    this.conflicts.push({ key: ply.key, kept, ignored: ply.move });
    return false;
  }
}

function upToLastUserMove(plies: readonly LinePly[]): LinePly[] {
  const last = plies.findLastIndex((ply) => ply.byUser);
  return plies.slice(0, last + 1);
}

function playOrExplain(position: ChessPosition, move: UciMove, lineIndex: number): ChessPosition {
  try {
    return position.play(move);
  } catch (error) {
    if (!(error instanceof IllegalMoveError)) throw error;
    throw new InvalidRepertoireError(`La línea ${lineIndex + 1} tiene una jugada ilegal: ${move}`, { cause: error });
  }
}
