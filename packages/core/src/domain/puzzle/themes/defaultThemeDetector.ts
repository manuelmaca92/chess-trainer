import { AdvantageThemeDetector } from './AdvantageThemeDetector';
import { GamePhaseThemeDetector } from './GamePhaseThemeDetector';
import { LengthThemeDetector } from './LengthThemeDetector';
import { MateThemeDetector } from './MateThemeDetector';
import { PromotionThemeDetector, QuietMoveThemeDetector } from './MoveCharacterThemeDetector';
import { SacrificeThemeDetector } from './SacrificeThemeDetector';
import { CompositeThemeDetector, type ThemeDetector } from './ThemeDetector';

/** Conjunto de detectores por defecto. Los motivos tácticos (horquilla, clavada...) se sumarán aquí. */
export function createDefaultThemeDetector(): ThemeDetector {
  return new CompositeThemeDetector([
    new MateThemeDetector(),
    new AdvantageThemeDetector(),
    new LengthThemeDetector(),
    new PromotionThemeDetector(),
    new QuietMoveThemeDetector(),
    new SacrificeThemeDetector(),
    new GamePhaseThemeDetector(),
  ]);
}
