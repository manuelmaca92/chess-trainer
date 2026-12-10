import { describe, expect, it } from 'vitest';
import {
  GameStatisticsBuilder,
  RepertoireBook,
  Score,
  assessUserMoves,
  diagnose,
  findRepertoireDeviation,
  gamePhaseOf,
  toUciMove,
  type GameStatistics,
  type MoveAssessment,
  type Repertoire,
} from '../../src/index';
import { analysisOf, playerGame } from '../support/InMemoryGames';
import { MoveSetBoard, line } from '../support/MoveSetBoard';

function assessment(overrides: Partial<MoveAssessment> = {}): MoveAssessment {
  return {
    ply: 20,
    move: toUciMove('a2a3'),
    judgement: 'good',
    loss: 0,
    phase: 'middlegame',
    underTimePressure: false,
    wasWinning: false,
    ...overrides,
  };
}

const EMPTY_STATS: GameStatistics = new GameStatisticsBuilder().build();

describe('Score como registro', () => {
  it('se guarda y se recupera igual, también los mates', () => {
    for (const score of [Score.centipawns(-35), Score.uciMate(3), Score.uciMate(-2), Score.checkmated()]) {
      expect(Score.fromRecord(score.toRecord()).toString()).toBe(score.toString());
    }
  });
});

describe('assessUserMoves', () => {
  const game = playerGame({ clocks: [170, 175, 12, 160] });
  const analysis = analysisOf(game, [0, 0, 300, 300, 0]);

  it('califica solo tus jugadas, con la fase, el reloj y si ibas ganando', () => {
    const [first, second] = assessUserMoves(game, analysis);

    expect(assessUserMoves(game, analysis)).toHaveLength(2);
    expect(first).toMatchObject({ ply: 0, judgement: 'good', phase: 'opening', underTimePressure: false, wasWinning: false });
    expect(second).toMatchObject({ ply: 2, judgement: 'blunder', secondsLeft: 12, underTimePressure: true, wasWinning: true });
    expect(second?.loss).toBeCloseTo(1.0, 1);
  });

  it('con negras califica las jugadas impares y omite las que no tienen análisis', () => {
    const asBlack = playerGame({ userColor: 'black' });

    expect(assessUserMoves(asBlack, analysisOf(asBlack, [0, 0, 0])).map((entry) => entry.ply)).toEqual([1]);
  });

  it('distingue apertura, medio juego y final', () => {
    expect([gamePhaseOf(5, 10), gamePhaseOf(25, 40), gamePhaseOf(25, 20)]).toEqual(['opening', 'middlegame', 'endgame']);
  });
});

describe('GameStatisticsBuilder', () => {
  it('cuenta resultados, fases, reloj, aperturas, errores caros y desvíos', () => {
    const recent = playerGame({ userRating: 1250 });
    const older = playerGame({ userColor: 'black', result: 'loss', ending: 'timeout', userRating: 1180, opening: { family: 'Sicilian Defense' } });
    const deviation = { repertoireId: 'r', repertoireName: 'Londres', key: 'k', ply: 2, played: toUciMove('g1f3'), playedSan: 'Nf3', expected: toUciMove('c1f4'), expectedSan: 'Bf4' };

    const stats = new GameStatisticsBuilder()
      .addGame(recent)
      .addAssessments(recent, [assessment({ judgement: 'blunder', loss: 0.6, wasWinning: true }), assessment({ judgement: 'inaccuracy', phase: 'endgame' })])
      .addGame(older)
      .addAssessments(older, [assessment({ judgement: 'mistake', loss: 0.25, underTimePressure: true })])
      .addDeviation(recent, deviation)
      .addDeviation(older, deviation)
      .build();

    expect(stats).toMatchObject({ games: 2, analyzedGames: 2, thrownAdvantages: 1 });
    expect(stats.byColor.white).toEqual({ games: 1, wins: 1, draws: 0, losses: 0 });
    expect(stats.byTimeClass).toEqual([{ timeClass: 'blitz', tally: { games: 2, wins: 1, draws: 0, losses: 1 }, currentRating: 1250 }]);
    expect(stats.phases.middlegame).toEqual({ moves: 2, inaccuracies: 0, mistakes: 1, blunders: 1 });
    expect(stats.phases.endgame).toEqual({ moves: 1, inaccuracies: 1, mistakes: 0, blunders: 0 });
    expect(stats.clock).toEqual({ pressuredMoves: 1, pressuredErrors: 1, calmMoves: 2, calmErrors: 1, losses: 1, lossesOnTime: 1 });
    expect(stats.openings.map((opening) => `${opening.color} ${opening.family}`)).toEqual(['white Queens Pawn Opening', 'black Sicilian Defense']);
    expect(stats.costliestMistakes.map((mistake) => mistake.assessment.loss)).toEqual([0.6, 0.25]);
    expect(stats.deviations).toEqual([{ deviation, games: 2, lastGameUrl: recent.url }]);
  });
});

describe('diagnose', () => {
  it('cada regla encuentra su punto débil y salen ordenados por urgencia', () => {
    const stats: GameStatistics = {
      ...EMPTY_STATS,
      analyzedGames: 5,
      thrownAdvantages: 3,
      phases: {
        opening: { moves: 40, inaccuracies: 0, mistakes: 1, blunders: 0 },
        middlegame: { moves: 60, inaccuracies: 0, mistakes: 2, blunders: 1 },
        endgame: { moves: 40, inaccuracies: 0, mistakes: 6, blunders: 4 },
      },
      clock: { pressuredMoves: 20, pressuredErrors: 6, calmMoves: 120, calmErrors: 8, losses: 3, lossesOnTime: 2 },
      openings: [{ family: 'Sicilian Defense', color: 'black', tally: { games: 4, wins: 0, draws: 1, losses: 3 } }],
    };

    const findings = diagnose(stats);

    expect(findings.map((finding) => finding.kind)).toEqual(['time-pressure', 'weak-phase', 'lost-on-time', 'weak-opening', 'thrown-advantages']);
    expect(findings[1]).toMatchObject({ kind: 'weak-phase', phase: 'endgame' });
    expect(findings[3]).toMatchObject({ family: 'Sicilian Defense', games: 4, score: 0.125 });
  });

  it('no inventa debilidades sin datos suficientes', () => {
    expect(diagnose(EMPTY_STATS)).toEqual([]);
  });
});

describe('findRepertoireDeviation', () => {
  const board = new MoveSetBoard();
  const london: Repertoire = {
    id: 'londres',
    name: 'Londres',
    color: 'white',
    startFen: MoveSetBoard.START,
    lines: [line('d2d4 d7d5 c1f4')],
    createdAt: '',
  };
  const books = [RepertoireBook.compile(london, board)];

  it('encuentra la primera posición del repertorio en la que jugaste otra cosa', () => {
    const game = playerGame({ moves: line('d2d4 d7d5 g1f3 g8f6') });

    expect(findRepertoireDeviation(game, books, board)).toMatchObject({ repertoireId: 'londres', ply: 2, played: 'g1f3', expected: 'c1f4' });
  });

  it('cambiar de apertura desde tu primera jugada no cuenta como salirse del repertorio', () => {
    expect(findRepertoireDeviation(playerGame({ moves: line('e2e4 e7e5 g1f3') }), books, board)).toBeUndefined();
  });

  it('no hay desvío si seguiste el repertorio o si no tienes repertorio de ese color', () => {
    expect(findRepertoireDeviation(playerGame({ moves: line('d2d4 d7d5 c1f4 e7e6') }), books, board)).toBeUndefined();
    expect(findRepertoireDeviation(playerGame({ userColor: 'black' }), books, board)).toBeUndefined();
  });
});
