import type { ChessPosition, ChessPositionFactory } from '../chess/ChessPosition';
import type { Fen } from '../chess/Fen';
import type { UciMove } from '../chess/UciMove';
import { judgementOf, winChancesLost, type JudgementThresholds, type MoveJudgement } from '../engine/MoveJudgement';
import { Score, type ScoreRecord } from '../engine/Score';
import { STANDARD_START_FEN, positionKey } from './Repertoire';

/** Lo que Stockfish dijo de una posición del catálogo de aperturas. */
export interface AnalyzedPosition {
  /** La posición como `positionKey`: así también la encuentran las transposiciones. */
  readonly key: string;
  /** Desde el punto de vista de quien mueve. */
  readonly score: ScoreRecord;
  /** La mejor continuación según el motor: la primera es la jugada que propone. */
  readonly line: readonly UciMove[];
  /** Las jugadas que se hacen desde aquí en las aperturas del catálogo y en los repertorios listos. */
  readonly bookMoves: readonly UciMove[];
}

/** El análisis de las posiciones del catálogo, para consultarlo por posición. */
export class OpeningAnalysis {
  private constructor(private readonly byKey: ReadonlyMap<string, AnalyzedPosition>) {}

  static of(positions: readonly AnalyzedPosition[]): OpeningAnalysis {
    return new OpeningAnalysis(new Map(positions.map((position) => [position.key, position])));
  }

  static empty(): OpeningAnalysis {
    return new OpeningAnalysis(new Map());
  }

  get size(): number {
    return this.byKey.size;
  }

  get(key: string): AnalyzedPosition | undefined {
    return this.byKey.get(key);
  }

  at(position: ChessPosition): AnalyzedPosition | undefined {
    return this.byKey.get(positionKey(position.fen));
  }

  /**
   * Qué tal es la jugada que lleva de `before` a `after`, comparando sus evaluaciones. Si `after` no está
   * analizada pero la jugada es la que propone el motor, es buena; si no, no se sabe.
   */
  judge(before: ChessPosition, move: UciMove, after: ChessPosition, thresholds?: JudgementThresholds): MoveJudgement | undefined {
    const start = this.at(before);
    if (start === undefined) return undefined;
    const end = this.at(after);
    if (end === undefined) return start.line[0] === move ? 'good' : undefined;
    return judgementOf(winChancesLost(Score.fromRecord(start.score), Score.fromRecord(end.score)), thresholds);
  }
}

/** Una posición del catálogo por analizar, con las jugadas que el catálogo hace desde ella. */
export interface CatalogPosition {
  readonly key: string;
  readonly fen: Fen;
  readonly bookMoves: readonly UciMove[];
}

interface FoundPosition {
  readonly fen: Fen;
  readonly bookMoves: Set<UciMove>;
}

/**
 * Todas las posiciones de unas líneas desde la posición inicial (las del catálogo y las de los repertorios
 * listos), también la final de cada una, sin repetir las que se alcanzan por transposición. Van en orden
 * alfabético de jugadas: las líneas que comparten comienzo quedan juntas y el motor aprovecha lo que ya
 * calculó.
 */
export function catalogPositions(lines: readonly (readonly UciMove[])[], positions: ChessPositionFactory): CatalogPosition[] {
  const found = new Map<string, FoundPosition>();
  const sorted = [...lines].sort((first, second) => first.join(' ').localeCompare(second.join(' ')));
  for (const moves of sorted) {
    let position = positions.fromFen(STANDARD_START_FEN);
    for (const move of moves) {
      positionIn(found, position).bookMoves.add(move);
      position = position.play(move);
    }
    positionIn(found, position);
  }
  return [...found].map(([key, { fen, bookMoves }]) => ({ key, fen, bookMoves: [...bookMoves] }));
}

function positionIn(found: Map<string, FoundPosition>, position: ChessPosition): FoundPosition {
  const key = positionKey(position.fen);
  const known = found.get(key);
  if (known !== undefined) return known;
  const created = { fen: position.fen, bookMoves: new Set<UciMove>() };
  found.set(key, created);
  return created;
}
