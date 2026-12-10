import type { PuzzleDraft } from '../PuzzleDraft';
import { THEMES, type Theme } from '../Theme';

/**
 * Cada detector reconoce un tipo de tema. Para añadir un motivo táctico nuevo (horquilla, clavada...)
 * se crea otro detector sin tocar los existentes (principio abierto/cerrado).
 */
export interface ThemeDetector {
  detect(draft: PuzzleDraft): readonly Theme[];
}

/** Composite: combina varios detectores y devuelve los temas sin repetir, en orden canónico. */
export class CompositeThemeDetector implements ThemeDetector {
  constructor(private readonly detectors: readonly ThemeDetector[]) {}

  detect(draft: PuzzleDraft): readonly Theme[] {
    const found = new Set(this.detectors.flatMap((detector) => detector.detect(draft)));
    return THEMES.filter((theme) => found.has(theme));
  }
}
