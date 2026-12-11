import { MASTERY_LEVELS, type LevelCounts, type MasteryLevel } from '@chess-trainer/core';
import { count } from './countText';

export const LEVEL_NAMES: Readonly<Record<MasteryLevel, string>> = {
  new: 'Nueva',
  seen: 'Vista',
  learned: 'Aprendida',
  consolidated: 'Consolidada',
  mastered: 'Dominada',
};

const LEVEL_PLURALS: Readonly<Record<MasteryLevel, string>> = {
  new: 'nuevas',
  seen: 'vistas',
  learned: 'aprendidas',
  consolidated: 'consolidadas',
  mastered: 'dominadas',
};

/** "2 dominadas · 1 aprendida · 3 nuevas": de la más sabida a la menos, sin los niveles vacíos. */
export function levelCountsText(counts: LevelCounts): string {
  return [...MASTERY_LEVELS]
    .reverse()
    .filter((level) => counts[level] > 0)
    .map((level) => count(counts[level], LEVEL_NAMES[level].toLowerCase(), LEVEL_PLURALS[level]))
    .join(' · ');
}
