import type { Color } from '../chess/Color';
import { GAME_PHASES, type GamePhase } from '../chess/GamePhase';
import type { GameStatistics, PhaseStats } from './GameStatistics';
import { rateOf, scoreOf } from './ResultTally';

/** Un punto débil detectado en tus partidas. `severity` ordena los hallazgos: más alto, más urgente. */
export type Finding = { readonly severity: number } & (
  | { readonly kind: 'weak-phase'; readonly phase: GamePhase; readonly rate: number; readonly averageRate: number }
  | { readonly kind: 'time-pressure'; readonly pressuredRate: number; readonly calmRate: number }
  | { readonly kind: 'lost-on-time'; readonly lossesOnTime: number; readonly losses: number }
  | { readonly kind: 'thrown-advantages'; readonly count: number; readonly games: number }
  | { readonly kind: 'weak-opening'; readonly family: string; readonly color: Color; readonly games: number; readonly score: number }
  | { readonly kind: 'repertoire-deviations'; readonly positions: number; readonly games: number }
);

/** Specification: cada regla mira las estadísticas y dice si encuentra un punto débil. */
export interface FindingRule {
  evaluate(stats: GameStatistics): readonly Finding[];
}

const errorsOf = (phase: PhaseStats): number => phase.mistakes + phase.blunders;

/** Una fase en la que fallas bastante más que en el resto de la partida. */
export class WeakPhaseRule implements FindingRule {
  constructor(
    private readonly minMoves = 30,
    private readonly minRatio = 1.3,
  ) {}

  evaluate(stats: GameStatistics): readonly Finding[] {
    const all = GAME_PHASES.map((phase) => stats.phases[phase]);
    const averageRate = rateOf(
      all.reduce((sum, phase) => sum + errorsOf(phase), 0),
      all.reduce((sum, phase) => sum + phase.moves, 0),
    );
    if (averageRate === 0) return [];
    return GAME_PHASES.flatMap((phase) => {
      const { moves } = stats.phases[phase];
      const rate = rateOf(errorsOf(stats.phases[phase]), moves);
      const ratio = rate / averageRate;
      return moves >= this.minMoves && ratio >= this.minRatio ? [{ kind: 'weak-phase', phase, rate, averageRate, severity: ratio }] : [];
    });
  }
}

/** Con poco tiempo en el reloj tus errores se disparan. */
export class TimePressureRule implements FindingRule {
  constructor(
    private readonly minMoves = 15,
    private readonly minRatio = 1.5,
  ) {}

  evaluate({ clock }: GameStatistics): readonly Finding[] {
    const pressuredRate = rateOf(clock.pressuredErrors, clock.pressuredMoves);
    const calmRate = rateOf(clock.calmErrors, clock.calmMoves);
    const ratio = pressuredRate / Math.max(calmRate, 0.01);
    if (clock.pressuredMoves < this.minMoves || ratio < this.minRatio) return [];
    return [{ kind: 'time-pressure', pressuredRate, calmRate, severity: ratio }];
  }
}

/** Muchas de tus derrotas son por tiempo. */
export class LostOnTimeRule implements FindingRule {
  constructor(
    private readonly minLosses = 2,
    private readonly minShare = 0.2,
  ) {}

  evaluate({ clock }: GameStatistics): readonly Finding[] {
    const share = rateOf(clock.lossesOnTime, clock.losses);
    if (clock.lossesOnTime < this.minLosses || share < this.minShare) return [];
    return [{ kind: 'lost-on-time', lossesOnTime: clock.lossesOnTime, losses: clock.losses, severity: 1 + share * 2 }];
  }
}

/** Partidas ganadas que se escapan con un error grave. */
export class ThrownAdvantagesRule implements FindingRule {
  constructor(
    private readonly minGames = 3,
    private readonly minPerGame = 0.3,
  ) {}

  evaluate(stats: GameStatistics): readonly Finding[] {
    const perGame = rateOf(stats.thrownAdvantages, stats.analyzedGames);
    if (stats.analyzedGames < this.minGames || perGame < this.minPerGame) return [];
    return [{ kind: 'thrown-advantages', count: stats.thrownAdvantages, games: stats.analyzedGames, severity: 1 + perGame }];
  }
}

/** Aperturas que juegas a menudo y en las que puntúas poco. */
export class WeakOpeningRule implements FindingRule {
  constructor(
    private readonly minGames = 3,
    private readonly maxScore = 0.35,
    private readonly maxFindings = 2,
  ) {}

  evaluate(stats: GameStatistics): readonly Finding[] {
    return stats.openings
      .filter(({ tally }) => tally.games >= this.minGames && scoreOf(tally) <= this.maxScore)
      .map(({ family, color, tally }): Finding => {
        const score = scoreOf(tally);
        return { kind: 'weak-opening', family, color, games: tally.games, score, severity: 1 + (0.5 - score) * 2 };
      })
      .sort((a, b) => b.severity - a.severity)
      .slice(0, this.maxFindings);
  }
}

/** En tus partidas jugaste otra cosa en posiciones que tu repertorio ya cubre. */
export class RepertoireDeviationRule implements FindingRule {
  evaluate(stats: GameStatistics): readonly Finding[] {
    if (stats.deviations.length === 0) return [];
    const games = stats.deviations.reduce((sum, deviation) => sum + deviation.games, 0);
    return [{ kind: 'repertoire-deviations', positions: stats.deviations.length, games, severity: 1 + Math.min(games, 10) / 5 }];
  }
}

export const DEFAULT_FINDING_RULES: readonly FindingRule[] = [
  new WeakPhaseRule(),
  new TimePressureRule(),
  new LostOnTimeRule(),
  new ThrownAdvantagesRule(),
  new WeakOpeningRule(),
  new RepertoireDeviationRule(),
];

/** Aplica todas las reglas y ordena los hallazgos del más urgente al menos. */
export function diagnose(stats: GameStatistics, rules: readonly FindingRule[] = DEFAULT_FINDING_RULES): Finding[] {
  return rules.flatMap((rule) => rule.evaluate(stats)).sort((a, b) => b.severity - a.severity);
}

/** Tus estadísticas y lo que más te conviene trabajar. */
export interface WeaknessProfile extends GameStatistics {
  readonly findings: readonly Finding[];
}
