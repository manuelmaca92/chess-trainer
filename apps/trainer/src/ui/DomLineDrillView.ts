import type { RepertoireSummary } from '@chess-trainer/core';
import { openingLabel } from '../openings/openingNames';
import type { DrillStatus, LineDrillView } from '../openings/OpeningsPorts';
import { element } from './dom';
import { formatDue } from './formatDue';
import type { OpeningsScreens } from './OpeningsScreens';

type StatusKind = DrillStatus['kind'];
type StatusOf<K extends StatusKind> = Extract<DrillStatus, { kind: K }>;

const STATUS_TEXT: { readonly [K in StatusKind]: (status: StatusOf<K>) => string } = {
  loading: () => 'Preparando la línea…',
  learn: ({ move }) => `Jugada nueva: ${move}. Juégala siguiendo la flecha.`,
  review: () => 'Tu turno: ¿qué juegas aquí?',
  correct: () => '¡Bien!',
  wrong: ({ move }) => `${move} no es la jugada de tu repertorio.`,
  retry: ({ move }) => `Era ${move}: juégala para seguir.`,
  'line-done': lineDoneText,
  idle: ({ nextDueAt, newLimitReached }) => {
    const next = nextDueAt === undefined ? '' : ` Próximo repaso: ${formatDue(nextDueAt)}.`;
    return `${newLimitReached ? 'Por hoy ya aprendiste suficientes jugadas nuevas.' : 'Todo al día.'}${next}`;
  },
  error: ({ message }) => `Algo falló: ${message}`,
};

const NEXT_AVAILABLE: ReadonlySet<StatusKind> = new Set(['line-done', 'error']);

function lineDoneText({ learned, remembered, forgotten }: StatusOf<'line-done'>): string {
  const parts = [
    learned > 0 ? `${learned} nuevas aprendidas` : '',
    remembered > 0 ? `${remembered} recordadas` : '',
    forgotten > 0 ? `${forgotten} para repasar pronto` : '',
  ].filter((part) => part !== '');
  return parts.length === 0 ? 'Línea completa.' : `Línea completa: ${parts.join(' · ')}.`;
}

/** Vista pasiva de la práctica de una línea, sobre el DOM de index.html. */
export class DomLineDrillView implements LineDrillView {
  private readonly title = element('drill-title', HTMLElement);
  private readonly stats = element('drill-stats', HTMLParagraphElement);
  private readonly status = element('drill-status', HTMLParagraphElement);
  private readonly moves = element('drill-moves', HTMLParagraphElement);
  private readonly backButton = element('drill-back', HTMLButtonElement);
  private readonly nextButton = element('drill-next', HTMLButtonElement);
  private readonly learnMoreButton = element('drill-learn-more', HTMLButtonElement);

  constructor(private readonly screens: OpeningsScreens) {}

  onBack(handler: () => void): void {
    this.backButton.addEventListener('click', handler);
  }

  onNextLine(handler: () => void): void {
    this.nextButton.addEventListener('click', handler);
  }

  onLearnMore(handler: () => void): void {
    this.learnMoreButton.addEventListener('click', handler);
  }

  open(): void {
    this.title.textContent = '';
    this.stats.textContent = '';
    this.moves.textContent = '';
    this.screens.show('drill');
  }

  showSummary(summary: RepertoireSummary): void {
    this.title.textContent = openingLabel(summary.name);
    this.stats.textContent = `${summary.due} para repasar · ${summary.fresh} nuevas · ${summary.learned} de ${summary.moves} aprendidas`;
  }

  showMoves(moves: string): void {
    this.moves.textContent = moves;
  }

  showStatus(status: DrillStatus): void {
    this.status.textContent = (STATUS_TEXT[status.kind] as (status: DrillStatus) => string)(status);
    this.status.dataset.kind = status.kind;
    this.nextButton.hidden = !NEXT_AVAILABLE.has(status.kind);
    this.learnMoreButton.hidden = !(status.kind === 'idle' && status.newLimitReached);
  }
}
