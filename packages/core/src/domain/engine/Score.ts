import type { Color } from '../chess/Color';
import { clamp } from '../shared/numbers';

/** Más allá de ±10 peones la probabilidad de ganar prácticamente no cambia. */
const MAX_CENTIPAWNS = 1000;
/** Pendiente de la curva logística que usa Lichess para pasar de centipeones a probabilidad. */
const WIN_CHANCES_SLOPE = 0.00368208;

/** Forma serializable (IndexedDB, JSON): centipeones, o "mate N" con el mismo signo que en UCI. */
export type ScoreRecord = { readonly cp: number } | { readonly mate: number };

type ScoreValue =
  | { readonly kind: 'centipawns'; readonly centipawns: number }
  | { readonly kind: 'mate'; readonly movesToMate: number; readonly sideToMoveWins: boolean };

/** Value object: evaluación del motor, siempre desde el punto de vista del bando que mueve. */
export class Score {
  private constructor(private readonly value: ScoreValue) {}

  static centipawns(centipawns: number): Score {
    return new Score({ kind: 'centipawns', centipawns });
  }

  /** Interpreta "score mate N" de UCI: con N > 0 da mate quien mueve; con N <= 0 lo recibe. */
  static uciMate(moves: number): Score {
    return new Score({ kind: 'mate', movesToMate: Math.abs(moves), sideToMoveWins: moves > 0 });
  }

  /** Quien mueve ya está en jaque mate. */
  static checkmated(): Score {
    return Score.uciMate(0);
  }

  /** Sin jugadas legales: mate (pierde quien mueve) o ahogado (tablas). */
  static withoutMoves(checkmate: boolean): Score {
    return checkmate ? Score.checkmated() : Score.centipawns(0);
  }

  static fromRecord(record: ScoreRecord): Score {
    return 'mate' in record ? Score.uciMate(record.mate) : Score.centipawns(record.cp);
  }

  toRecord(): ScoreRecord {
    if (this.value.kind === 'centipawns') return { cp: this.value.centipawns };
    return { mate: this.value.sideToMoveWins ? this.value.movesToMate : -this.value.movesToMate };
  }

  isForcedMateForSideToMove(): boolean {
    return this.value.kind === 'mate' && this.value.sideToMoveWins;
  }

  /** Jugadas hasta el mate si hay un mate forzado (a favor o en contra); si no, undefined. */
  movesToMate(): number | undefined {
    return this.value.kind === 'mate' ? this.value.movesToMate : undefined;
  }

  /** Probabilidad de ganar en la escala [-1, 1] (fórmula pública de Lichess). */
  winChances(): number {
    if (this.value.kind === 'mate') {
      return this.value.sideToMoveWins ? 1 : -1;
    }
    const centipawns = clamp(this.value.centipawns, -MAX_CENTIPAWNS, MAX_CENTIPAWNS);
    return 2 / (1 + Math.exp(-WIN_CHANCES_SLOPE * centipawns)) - 1;
  }

  /** La misma evaluación vista desde las blancas, sabiendo a quién le toca mover. */
  forWhite(sideToMove: Color): Score {
    return sideToMove === 'white' ? this : this.fromOpponentPerspective();
  }

  fromOpponentPerspective(): Score {
    if (this.value.kind === 'mate') {
      return new Score({ ...this.value, sideToMoveWins: !this.value.sideToMoveWins });
    }
    return Score.centipawns(-this.value.centipawns);
  }

  toString(): string {
    if (this.value.kind === 'mate') {
      return `#${this.value.sideToMoveWins ? '' : '-'}${this.value.movesToMate}`;
    }
    const pawns = this.value.centipawns / 100;
    return `${pawns >= 0 ? '+' : ''}${pawns.toFixed(2)}`;
  }
}
