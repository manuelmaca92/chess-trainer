import type { Color, Puzzle, RatingChange, TrainingSummary } from '@chess-trainer/core';
import type { StartingLevel, TrainerStatus, TrainerView } from '../training/TrainerPorts';
import { element, textElement } from './dom';
import { themeLabel } from './themeLabels';

type StatusKind = TrainerStatus['kind'];
type StatusOf<K extends StatusKind> = Extract<TrainerStatus, { kind: K }>;

const COLOR_NAMES: Readonly<Record<Color, string>> = { white: 'blancas', black: 'negras' };

const STATUS_TEXT: { readonly [K in StatusKind]: (status: StatusOf<K>) => string } = {
  loading: () => 'Buscando un puzzle…',
  'your-turn': ({ color, retry }) =>
    retry ? `Otra vez: juegan ${COLOR_NAMES[color]}. Este intento no cambia tu rating.` : `Juegan ${COLOR_NAMES[color]}: encuentra la mejor jugada.`,
  correct: () => '¡Correcto! Sigue.',
  finished: ({ solved }) => (solved ? '¡Resuelto!' : 'No era esa jugada. Puedes reintentarlo o ver la solución.'),
  'retry-finished': ({ solved }) => (solved ? '¡Ahora sí! Lo resolviste en el reintento.' : 'Tampoco era esa jugada.'),
  solution: () => 'Así se resolvía.',
  exhausted: () => 'Ya hiciste todos los puzzles disponibles para tu nivel.',
  error: ({ message }) => `Algo falló: ${message}`,
};

const SOLUTION_AVAILABLE: ReadonlySet<StatusKind> = new Set(['your-turn', 'correct', 'finished', 'retry-finished']);
const NEXT_AVAILABLE: ReadonlySet<StatusKind> = new Set(['finished', 'retry-finished', 'solution', 'error']);

/** Terminó sin resolverse (o se vio la solución): se puede volver a intentar. */
function canRetry(status: TrainerStatus): boolean {
  if (status.kind === 'solution') return true;
  return (status.kind === 'finished' || status.kind === 'retry-finished') && !status.solved;
}

function solvedNow(status: TrainerStatus): boolean {
  return (status.kind === 'finished' || status.kind === 'retry-finished') && status.solved;
}

/** Para los colores del mensaje: verde si salió bien, rojo si no. */
function toneOf(status: TrainerStatus): string {
  if (status.kind !== 'finished' && status.kind !== 'retry-finished') return status.kind;
  return status.solved ? 'finished' : 'failed';
}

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
  private readonly retryButton = element('retry', HTMLButtonElement);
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

  onRetry(handler: () => void): void {
    this.retryButton.addEventListener('click', handler);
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
    this.status.dataset.kind = toneOf(status);
    this.solutionButton.hidden = !SOLUTION_AVAILABLE.has(status.kind) || solvedNow(status);
    this.retryButton.hidden = !canRetry(status);
    this.nextButton.hidden = !NEXT_AVAILABLE.has(status.kind);
    this.renderDetails('puzzle' in status ? status.puzzle : undefined);
    if (status.kind === 'finished') this.renderDelta(status.change);
    if (status.kind === 'loading') this.ratingDelta.hidden = true;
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
