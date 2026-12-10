import { materialBalance } from '../../chess/material';
import { solverColorOf, type PuzzleDraft } from '../PuzzleDraft';
import type { Theme } from '../Theme';
import type { ThemeDetector } from './ThemeDetector';

const DEFAULT_MIN_MATERIAL_GIVEN = 2;

/** Quien resuelve entrega material (al menos una calidad) en algún momento de la solución. */
export class SacrificeThemeDetector implements ThemeDetector {
  constructor(private readonly minMaterialGiven = DEFAULT_MIN_MATERIAL_GIVEN) {}

  detect(draft: PuzzleDraft): readonly Theme[] {
    const solver = solverColorOf(draft);
    const { positions, settledPosition } = draft.solution;
    const balances = [...positions, settledPosition].map((position) => materialBalance(position, solver));
    const startingBalance = materialBalance(draft.candidate.positionAfter, solver);
    return startingBalance - Math.min(...balances) >= this.minMaterialGiven ? ['sacrifice'] : [];
  }
}
