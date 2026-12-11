import { IllegalMoveError, type ChessPosition, type ChessPositionFactory } from '../chess/ChessPosition';
import type { UciMove } from '../chess/UciMove';
import { DEFAULT_JUDGEMENT_THRESHOLDS, isAtLeast, type JudgementThresholds, type MoveJudgement } from '../engine/MoveJudgement';
import type { OpeningAnalysis } from './OpeningAnalysis';
import { positionKey, type Repertoire, type RepertoireLine } from './Repertoire';

export interface EnrichmentSettings {
  /** Tus jugadas que se añaden cuando una línea termina en una jugada normal del rival. */
  readonly replyMoves: number;
  /** Tus jugadas que se añaden para castigar un error del rival. */
  readonly punishMoves: number;
  /** Desde qué calificación una jugada del rival se castiga. */
  readonly punishFrom: MoveJudgement;
  readonly thresholds: JudgementThresholds;
}

export const DEFAULT_ENRICHMENT_SETTINGS: EnrichmentSettings = {
  replyMoves: 1,
  punishMoves: 3,
  punishFrom: 'mistake',
  thresholds: DEFAULT_JUDGEMENT_THRESHOLDS,
};

/**
 * Completa las líneas de un repertorio con el análisis de Stockfish del catálogo:
 * - una línea que termina en una jugada del rival recibe tu respuesta y, si esa jugada es un error,
 *   las jugadas para castigarlo;
 * - donde mueve el rival (después de tu primera jugada), los errores suyos que trae el catálogo y que el
 *   repertorio no cubre se añaden al final como líneas de castigo.
 * Lo que el análisis no conoce queda como estaba. Las jugadas añadidas son tarjetas como las demás.
 */
export function enrichRepertoire(
  repertoire: Repertoire,
  analysis: OpeningAnalysis,
  positions: ChessPositionFactory,
  settings: EnrichmentSettings = DEFAULT_ENRICHMENT_SETTINGS,
): Repertoire {
  if (analysis.size === 0) return repertoire;
  try {
    return { ...repertoire, lines: new RepertoireEnricher(repertoire, analysis, positions, settings).lines() };
  } catch (error) {
    // Una jugada ilegal: el repertorio se deja tal cual y al compilarlo se explica qué línea falla.
    if (error instanceof IllegalMoveError) return repertoire;
    throw error;
  }
}

interface WalkedLine {
  readonly moves: RepertoireLine;
  readonly end: ChessPosition;
  /** La posición antes de la última jugada; undefined si la línea está vacía. */
  readonly beforeLast: ChessPosition | undefined;
}

/** Una posición en la que mueve el rival y las jugadas para llegar a ella. */
interface RivalTurn {
  readonly position: ChessPosition;
  readonly path: readonly UciMove[];
}

class RepertoireEnricher {
  /** Tu jugada en cada posición: la primera que aparece, como al compilar. */
  private readonly userMoves = new Map<string, UciMove>();
  private readonly rivalMoves = new Map<string, Set<UciMove>>();
  private readonly rivalTurns = new Map<string, RivalTurn>();
  /** Las posiciones ya jugadas, por sus jugadas: las líneas comparten comienzos y no hace falta repetirlos. */
  private readonly reached = new Map<string, ChessPosition>();

  constructor(
    private readonly repertoire: Repertoire,
    private readonly analysis: OpeningAnalysis,
    private readonly positions: ChessPositionFactory,
    private readonly settings: EnrichmentSettings,
  ) {}

  lines(): RepertoireLine[] {
    const walked = this.repertoire.lines.map((line) => this.walk(line));
    return [...walked.map((line) => this.extend(line)), ...this.punishments()];
  }

  private walk(moves: RepertoireLine): WalkedLine {
    let position = this.positions.fromFen(this.repertoire.startFen);
    let beforeLast: ChessPosition | undefined;
    let userMoved = false;
    for (const [ply, move] of moves.entries()) {
      this.note(position, moves.slice(0, ply), move, userMoved);
      userMoved ||= this.isUserTurn(position);
      beforeLast = position;
      position = this.play(position, move, moves.slice(0, ply + 1).join(' '));
    }
    return { moves, end: position, beforeLast };
  }

  /** Juega `move` en `before`; `path` son las jugadas desde el principio: si ya se jugaron en otra línea, no se repiten. */
  private play(before: ChessPosition, move: UciMove, path: string): ChessPosition {
    const known = this.reached.get(path);
    if (known !== undefined) return known;
    const position = before.play(move);
    this.reached.set(path, position);
    return position;
  }

  private note(position: ChessPosition, path: readonly UciMove[], move: UciMove, afterUserMove: boolean): void {
    const key = positionKey(position.fen);
    if (this.isUserTurn(position)) {
      if (!this.userMoves.has(key)) this.userMoves.set(key, move);
      return;
    }
    this.rivalMoves.set(key, (this.rivalMoves.get(key) ?? new Set<UciMove>()).add(move));
    if (afterUserMove && !this.rivalTurns.has(key)) this.rivalTurns.set(key, { position, path });
  }

  /** Si la línea termina en una jugada del rival a la que no respondes en otra línea, se añade tu respuesta. */
  private extend({ moves, end, beforeLast }: WalkedLine): RepertoireLine {
    const last = moves.at(-1);
    if (beforeLast === undefined || last === undefined || !this.isUserTurn(end)) return moves;
    if (this.userMoves.has(positionKey(end.fen))) return moves;
    const userMoves = this.deservesPunishment(beforeLast, last, end) ? this.settings.punishMoves : this.settings.replyMoves;
    return [...moves, ...this.continuation(end, userMoves)];
  }

  private punishments(): RepertoireLine[] {
    const punished = new Set<string>();
    const lines: RepertoireLine[] = [];
    for (const [key, turn] of this.rivalTurns) {
      for (const move of this.analysis.get(key)?.bookMoves ?? []) {
        const line = this.rivalMoves.get(key)?.has(move) ? undefined : this.punishment(turn, move, punished);
        if (line !== undefined) lines.push(line);
      }
    }
    return lines;
  }

  /** La línea para castigar `move` si es un error que el repertorio no cubre (y no se castigó ya). */
  private punishment({ position, path }: RivalTurn, move: UciMove, punished: Set<string>): RepertoireLine | undefined {
    const after = position.play(move);
    const key = positionKey(after.fen);
    if (punished.has(key) || this.userMoves.has(key) || !this.deservesPunishment(position, move, after)) return undefined;
    const reply = this.continuation(after, this.settings.punishMoves);
    if (reply.length === 0) return undefined;
    punished.add(key);
    return [...path, move, ...reply];
  }

  private deservesPunishment(before: ChessPosition, move: UciMove, after: ChessPosition): boolean {
    const judgement = this.analysis.judge(before, move, after, this.settings.thresholds);
    return judgement !== undefined && isAtLeast(judgement, this.settings.punishFrom);
  }

  /** Lo que propone el motor desde `position` (te toca a ti), hasta tu jugada número `userMoves`. */
  private continuation(position: ChessPosition, userMoves: number): UciMove[] {
    const line = this.analysis.at(position)?.line ?? [];
    const plies = Math.min(line.length, 2 * userMoves - 1);
    return line.slice(0, plies % 2 === 0 ? plies - 1 : plies);
  }

  private isUserTurn(position: ChessPosition): boolean {
    return position.sideToMove === this.repertoire.color;
  }
}
