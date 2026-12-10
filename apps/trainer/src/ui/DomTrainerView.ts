import type { Color, Puzzle, RatingChange, TrainingSummary } from '@chess-trainer/core';
import type { HistoryStep, MoveNavigation } from '../board/PositionHistory';
import type { StartingLevel, TrainerStatus, TrainerView } from '../training/TrainerPorts';
import { element, textElement } from './dom';
import { DomMoveBar } from './DomMoveBar';
import { themeLabel } from './themeLabels';

type StatusKind = TrainerStatus['kind'];
type StatusOf<K extends StatusKind> = Extract<TrainerStatus, { kind: K }>;

const COLOR_NAMES: Readonly<Record<Color, string>> = { white: 'blancas', black: 'negras' };

const STATUS_TEXT: { readonly [K in StatusKind]: (status: StatusOf<K>) => string } = {
  loading: () => 'Buscando un puzzle…',
  'your-turn': ({ color }) => `Juegan ${COLOR_NAMES[color]}: encuentra la mejor jugada.`,
  correct: () => '¡Correcto! Sigue.',
  wrong: () => 'No es esa jugada: prueba otra. El puzzle ya cuenta como fallado, pero puedes seguir buscando.',
  solved: ({ change }) => (change === undefined ? '¡Resuelto! Cuenta como fallado por el error de antes.' : '¡Resuelto!'),
  solution: () => 'Así se resolvía. Con las flechas puedes repasarla.',
  exhausted: () => 'Ya hiciste todos los puzzles disponibles para tu nivel.',
  error: ({ message }) => `Algo falló: ${message}`,
};

const SOLUTION_AVAILABLE: ReadonlySet<StatusKind> = new Set(['your-turn', 'correct', 'wrong']);
const NEXT_AVAILABLE: ReadonlySet<StatusKind> = new Set(['wrong', 'solved', 'solution', 'error']);

/** Para los colores del mensaje: verde si salió bien, rojo si no. */
const TONES: Partial<Record<StatusKind, string>> = { solved: 'finished', wrong: 'failed' };

/** Vista pasiva sobre el DOM de index.html. */
export class DomTrainerView implements TrainerView {
  private readonly rating = element('rating', HTMLElement);
  private readonly ratingDelta = element('rating-delta', HTMLElement);
  private readonly stats = element('stats', HTMLParagraphElement);
  private readonly onboarding = element('onboarding', HTMLElement);
  private readonly levels = element('levels', HTMLDivElement);
  private readonly trainer = element('trainer', HTMLElement);
  private readonly status = element('status', HTMLParagraphElement);
  private readonly details = element('details', HTMLParagraphElement);
  private readonly solutionButton = element('solution', HTMLButtonElement);
  private readonly nextButton = element('next', HTMLButtonElement);
  private readonly moveBar = new DomMoveBar('move-bar');
  private levelHandler: (rating: number) => void = () => undefined;

  onLevelChosen(handler: (rating: number) => void): void {
    this.levelHandler = handler;
  }

  onNext(handler: () => void): void {
    this.nextButton.addEventListener('click', handler);
  }

  onShowSolution(handler: () => void): void {
    this.solutionButton.addEventListener('click', handler);
  }

  onNavigate(handler: (step: HistoryStep) => void): void {
    this.moveBar.onNavigate(handler);
  }

  showNavigation(navigation: MoveNavigation | undefined): void {
    this.moveBar.show(navigation);
  }

  showOnboarding(levels: readonly StartingLevel[]): void {
    this.onboarding.hidden = false;
    this.trainer.hidden = true;
    this.levels.replaceChildren(...levels.map((level) => this.levelButton(level)));
  }

  showSummary(summary: TrainingSummary): void {
    this.rating.textContent = `${summary.rating}${summary.provisional ? '?' : ''}`;
    this.rating.title = `Desviación: ±${summary.deviation}`;
    this.stats.textContent =
      summary.attempts === 0
        ? 'Tu rating se ajustará con cada puzzle.'
        : `${summary.solved} de ${summary.attempts} resueltos · racha de ${summary.streak}`;
  }

  showStatus(status: TrainerStatus): void {
    this.onboarding.hidden = true;
    this.trainer.hidden = false;
    this.status.textContent = (STATUS_TEXT[status.kind] as (status: TrainerStatus) => string)(status);
    this.status.dataset.kind = TONES[status.kind] ?? status.kind;
    this.solutionButton.hidden = !SOLUTION_AVAILABLE.has(status.kind);
    this.nextButton.hidden = !NEXT_AVAILABLE.has(status.kind);
    this.renderDetails('puzzle' in status ? status.puzzle : undefined);
    if ('change' in status && status.change !== undefined) this.renderDelta(status.change);
    if (status.kind === 'loading') this.ratingDelta.hidden = true;
    if (status.kind === 'wrong') this.shakeStatus();
  }

  /** Cada jugada equivocada sacude el mensaje, aunque el texto sea el mismo que el del error anterior. */
  private shakeStatus(): void {
    this.status.classList.remove('shake');
    // Medir obliga al navegador a aplicar el cambio: sin esto, quitar y poner la clase no repite la animación.
    this.status.getBoundingClientRect();
    this.status.classList.add('shake');
  }

  private levelButton(level: StartingLevel): HTMLButtonElement {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'level';
    button.append(textElement('strong', level.label), textElement('span', level.description));
    button.addEventListener('click', () => {
      this.levelHandler(level.rating);
    });
    return button;
  }

  /** Los temas se muestran solo al terminar: antes serían una pista ("Mate en 2"). */
  private renderDetails(puzzle: Puzzle | undefined): void {
    this.details.hidden = puzzle === undefined;
    if (puzzle === undefined) return;
    const description = [`Puzzle de ${puzzle.rating}`, ...puzzle.themes.map(themeLabel)].join(' · ');
    const parts: Node[] = [document.createTextNode(description)];
    if (puzzle.source.gameUrl !== undefined) parts.push(document.createTextNode(' · '), gameLink(puzzle.source.gameUrl));
    this.details.replaceChildren(...parts);
  }

  private renderDelta(change: RatingChange): void {
    const delta = Math.round(change.after.rating) - Math.round(change.before.rating);
    this.ratingDelta.hidden = false;
    this.ratingDelta.textContent = change.rated ? `${delta >= 0 ? '+' : '−'}${Math.abs(delta)}` : 'repetido';
    this.ratingDelta.dataset.trend = !change.rated ? 'none' : delta >= 0 ? 'up' : 'down';
  }
}

function gameLink(url: string): HTMLAnchorElement {
  const link = document.createElement('a');
  link.href = url;
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  link.textContent = 'ver la partida';
  return link;
}
