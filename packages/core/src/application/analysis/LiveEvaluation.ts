import type { ChessPositionFactory } from '../../domain/chess/ChessPosition';
import { sideToMoveOf, type Fen } from '../../domain/chess/Fen';
import { AnalysisLimit } from '../../domain/engine/AnalysisLimit';
import type { ChessEngine, EngineAnalysis, SearchWatcher } from '../../domain/engine/ChessEngine';
import { Score, type ScoreRecord } from '../../domain/engine/Score';
import { positionKey } from '../../domain/openings/Repertoire';
import type { EngineLauncher } from '../ports/EnginePorts';

/** Lo que ve el motor de una posición, desde las blancas. */
export interface LiveScore {
  readonly whiteScore: ScoreRecord;
  readonly depth: number;
  /** false mientras el motor sigue pensando: la cifra todavía puede cambiar. */
  readonly final: boolean;
}

/** Recibe cada evaluación nueva; undefined si el motor no pudo evaluar la posición. */
export type LiveScoreListener = (score: LiveScore | undefined) => void;

export interface LiveEvaluationSettings {
  readonly limit: AnalysisLimit;
}

/** Lo mismo que el análisis previo (2 millones de nodos) si el equipo llega, pero nunca más de un segundo. */
export const DEFAULT_LIVE_EVALUATION_SETTINGS: LiveEvaluationSettings = { limit: AnalysisLimit.capped(2_000_000, 1_000) };

/**
 * Evalúa con el motor del dispositivo la posición que se está viendo y avisa a cada profundidad, como la
 * barra de Chess.com. Solo piensa en la última posición pedida: pedir otra, o parar, detiene la anterior.
 * Recuerda lo que ya evaluó y arranca el motor la primera vez que hace falta.
 */
export class LiveEvaluation {
  private engine: Promise<ChessEngine> | undefined;
  private current: LiveSearch | undefined;
  private readonly evaluated = new Map<string, LiveScore>();

  constructor(
    private readonly launcher: EngineLauncher,
    private readonly positions: ChessPositionFactory,
    private readonly settings: LiveEvaluationSettings = DEFAULT_LIVE_EVALUATION_SETTINGS,
  ) {}

  evaluate(fen: Fen, listener: LiveScoreListener): void {
    this.stop();
    const known = this.evaluated.get(positionKey(fen));
    if (known !== undefined) {
      listener(known);
      return;
    }
    const search = new LiveSearch(fen, listener, this.positions);
    this.current = search;
    void this.run(search);
  }

  /** Deja de pensar: ya nadie mira la barra. */
  stop(): void {
    this.current?.cancel();
    this.current = undefined;
  }

  private async run(search: LiveSearch): Promise<void> {
    try {
      const engine = await this.started();
      const analysis = await engine.analyse({ fen: search.fen, limit: this.settings.limit, multiPv: 1 }, search);
      const score = search.finish(analysis);
      if (score !== undefined) this.evaluated.set(positionKey(search.fen), score);
    } catch {
      // Sin motor (no cargó o se detuvo) no hay barra en vivo; la próxima posición lo vuelve a intentar.
      this.engine = undefined;
      search.fail();
    }
  }

  private started(): Promise<ChessEngine> {
    this.engine ??= this.launcher.launch();
    return this.engine;
  }
}

/** Una búsqueda en vivo: avisa de lo que ve el motor hasta que termina o deja de interesar. */
class LiveSearch implements SearchWatcher {
  private cancelled = false;

  constructor(
    readonly fen: Fen,
    private readonly listener: LiveScoreListener,
    private readonly positions: ChessPositionFactory,
  ) {}

  get stopRequested(): boolean {
    return this.cancelled;
  }

  cancel(): void {
    this.cancelled = true;
  }

  progressed(analysis: EngineAnalysis): void {
    const best = analysis.lines[0];
    if (best !== undefined) this.report(best.score, best.depth, false);
  }

  /** Lo último que vio el motor, ya definitivo; undefined si dejó de interesar. */
  finish(analysis: EngineAnalysis): LiveScore | undefined {
    const best = analysis.lines[0];
    const score = best?.score ?? Score.withoutMoves(this.positions.fromFen(this.fen).isCheckmate());
    return this.report(score, best?.depth ?? 0, true);
  }

  fail(): void {
    if (!this.cancelled) this.listener(undefined);
  }

  private report(score: Score, depth: number, final: boolean): LiveScore | undefined {
    if (this.cancelled) return undefined;
    const live = { whiteScore: score.forWhite(sideToMoveOf(this.fen)).toRecord(), depth, final };
    this.listener(live);
    return live;
  }
}
