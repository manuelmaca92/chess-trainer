import type { Color } from '../chess/Color';
import { GAME_PHASES, type GamePhase } from '../chess/GamePhase';
import type { RepertoireDeviation } from '../openings/RepertoireDeviation';
import { isSeriousError, type MoveAssessment, type MoveJudgement } from './MoveAssessment';
import type { PlayerGame, TimeClass } from './PlayerGame';
import { EMPTY_TALLY, withResult, type ResultTally } from './ResultTally';

export interface PhaseStats {
  readonly moves: number;
  readonly inaccuracies: number;
  readonly mistakes: number;
  readonly blunders: number;
}

export interface ClockStats {
  readonly pressuredMoves: number;
  readonly pressuredErrors: number;
  readonly calmMoves: number;
  readonly calmErrors: number;
  readonly losses: number;
  readonly lossesOnTime: number;
}

export interface TimeClassStats {
  readonly timeClass: TimeClass;
  readonly tally: ResultTally;
  /** Tu rating en la partida más reciente de ese ritmo. */
  readonly currentRating: number;
}

export interface OpeningStats {
  readonly family: string;
  readonly color: Color;
  readonly tally: ResultTally;
}

export interface CostlyMistake {
  readonly gameId: string;
  readonly gameUrl: string;
  readonly playedAt: string;
  readonly opponent: string;
  readonly assessment: MoveAssessment;
}

/** Una misma salida de tu repertorio, repetida en una o varias partidas. */
export interface DeviationStats {
  readonly deviation: RepertoireDeviation;
  readonly games: number;
  readonly lastGameUrl: string;
}

export interface GameStatistics {
  readonly games: number;
  readonly analyzedGames: number;
  readonly byColor: Readonly<Record<Color, ResultTally>>;
  readonly byTimeClass: readonly TimeClassStats[];
  readonly phases: Readonly<Record<GamePhase, PhaseStats>>;
  readonly clock: ClockStats;
  /** Errores graves cometidos con la partida ganada. */
  readonly thrownAdvantages: number;
  readonly openings: readonly OpeningStats[];
  readonly costliestMistakes: readonly CostlyMistake[];
  readonly deviations: readonly DeviationStats[];
}

const EMPTY_PHASE: PhaseStats = { moves: 0, inaccuracies: 0, mistakes: 0, blunders: 0 };
const EMPTY_CLOCK: ClockStats = { pressuredMoves: 0, pressuredErrors: 0, calmMoves: 0, calmErrors: 0, losses: 0, lossesOnTime: 0 };
const JUDGEMENT_FIELD: Readonly<Record<MoveJudgement, keyof PhaseStats | undefined>> = {
  good: undefined,
  inaccuracy: 'inaccuracies',
  mistake: 'mistakes',
  blunder: 'blunders',
};
const MAX_COSTLY_MISTAKES = 5;

/**
 * Builder: acumula partidas, análisis y desvíos del repertorio, y al final entrega las estadísticas.
 * Las partidas deben llegar de la más reciente a la más antigua.
 */
export class GameStatisticsBuilder {
  private games = 0;
  private analyzedGames = 0;
  private byColor: Record<Color, ResultTally> = { white: EMPTY_TALLY, black: EMPTY_TALLY };
  private readonly byTimeClass = new Map<TimeClass, TimeClassStats>();
  private phases = Object.fromEntries(GAME_PHASES.map((phase) => [phase, EMPTY_PHASE])) as Record<GamePhase, PhaseStats>;
  private clock = EMPTY_CLOCK;
  private thrownAdvantages = 0;
  private readonly openings = new Map<string, OpeningStats>();
  private mistakes: CostlyMistake[] = [];
  private readonly deviations = new Map<string, DeviationStats>();

  addGame(game: PlayerGame): this {
    this.games++;
    this.byColor = { ...this.byColor, [game.userColor]: withResult(this.byColor[game.userColor], game.result) };
    this.addTimeClass(game);
    this.addOpening(game);
    if (game.result === 'loss') {
      const onTime = game.ending === 'timeout' ? 1 : 0;
      this.clock = { ...this.clock, losses: this.clock.losses + 1, lossesOnTime: this.clock.lossesOnTime + onTime };
    }
    return this;
  }

  addAssessments(game: PlayerGame, assessments: readonly MoveAssessment[]): this {
    this.analyzedGames++;
    for (const assessment of assessments) this.addAssessment(assessment);
    const serious = assessments.filter(isSeriousError);
    this.thrownAdvantages += serious.filter((assessment) => assessment.wasWinning).length;
    const costly = serious.map((assessment) => mistakeOf(game, assessment));
    this.mistakes = [...this.mistakes, ...costly].sort((a, b) => b.assessment.loss - a.assessment.loss).slice(0, MAX_COSTLY_MISTAKES);
    return this;
  }

  addDeviation(game: PlayerGame, deviation: RepertoireDeviation): this {
    const id = `${deviation.repertoireId}|${deviation.key}|${deviation.played}`;
    const known = this.deviations.get(id);
    // Las partidas llegan de la más reciente a la más antigua: la primera es la última jugada.
    this.deviations.set(id, { deviation, games: (known?.games ?? 0) + 1, lastGameUrl: known?.lastGameUrl ?? game.url });
    return this;
  }

  build(): GameStatistics {
    return {
      games: this.games,
      analyzedGames: this.analyzedGames,
      byColor: this.byColor,
      byTimeClass: [...this.byTimeClass.values()].sort((a, b) => b.tally.games - a.tally.games),
      phases: this.phases,
      clock: this.clock,
      thrownAdvantages: this.thrownAdvantages,
      openings: [...this.openings.values()].sort((a, b) => b.tally.games - a.tally.games),
      costliestMistakes: this.mistakes,
      deviations: [...this.deviations.values()].sort((a, b) => b.games - a.games),
    };
  }

  private addTimeClass(game: PlayerGame): void {
    const known = this.byTimeClass.get(game.timeClass);
    const tally = withResult(known?.tally ?? EMPTY_TALLY, game.result);
    this.byTimeClass.set(game.timeClass, { timeClass: game.timeClass, tally, currentRating: known?.currentRating ?? game.userRating });
  }

  private addOpening(game: PlayerGame): void {
    const family = game.opening.family;
    if (family === undefined) return;
    const id = `${game.userColor}|${family}`;
    const tally = withResult(this.openings.get(id)?.tally ?? EMPTY_TALLY, game.result);
    this.openings.set(id, { family, color: game.userColor, tally });
  }

  private addAssessment(assessment: MoveAssessment): void {
    const phase = this.phases[assessment.phase];
    const field = JUDGEMENT_FIELD[assessment.judgement];
    const counted = { ...phase, moves: phase.moves + 1 };
    this.phases = { ...this.phases, [assessment.phase]: field === undefined ? counted : { ...counted, [field]: phase[field] + 1 } };
    const error = isSeriousError(assessment) ? 1 : 0;
    const clock = this.clock;
    this.clock = assessment.underTimePressure
      ? { ...clock, pressuredMoves: clock.pressuredMoves + 1, pressuredErrors: clock.pressuredErrors + error }
      : { ...clock, calmMoves: clock.calmMoves + 1, calmErrors: clock.calmErrors + error };
  }
}

function mistakeOf(game: PlayerGame, assessment: MoveAssessment): CostlyMistake {
  return { gameId: game.id, gameUrl: game.url, playedAt: game.playedAt, opponent: game.opponent.name, assessment };
}
