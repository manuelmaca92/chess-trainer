import type { RepertoireSummary } from '@chess-trainer/core';
import { openingLabel } from '../openings/openingNames';
import type { DrillSessionKind, DrillStatus, ExamResult, LineDrillView, LineResult } from '../openings/OpeningsPorts';
import { count } from './countText';
import { element } from './dom';
import { formatDue } from './formatDue';
import { LEVEL_NAMES } from './masteryText';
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
  'recall-start': () => 'Ahora repite la línea entera de memoria, sin flechas.',
  recall: () => 'De memoria: ¿qué juegas aquí?',
  'recall-again': ({ mistakes }) =>
    `${mistakes === 1 ? 'Un fallo' : `${mistakes} fallos`}: otra vez desde el principio, hasta que salga sin fallos.`,
  'line-done': ({ result }) => lineDoneText(result),
  idle: ({ nextDueAt, newLimitReached }) => {
    const next = nextDueAt === undefined ? '' : ` Próximo repaso: ${formatDue(nextDueAt)}.`;
    return `${newLimitReached ? 'Por hoy ya aprendiste suficientes jugadas nuevas.' : 'Todo al día.'}${next}`;
  },
  error: ({ message }) => `Algo falló: ${message}`,
};

const NEXT_AVAILABLE: ReadonlySet<StatusKind> = new Set(['line-done', 'error']);

/** Etiquetas de la pantalla según sea la práctica normal o el examen de una línea. */
const SESSION_LABELS: Readonly<Record<DrillSessionKind, { readonly back: string; readonly next: string }>> = {
  practice: { back: '← Repertorios', next: 'Siguiente línea' },
  exam: { back: '← Líneas', next: 'Volver a las líneas' },
};

function lineDoneText(result: LineResult): string {
  const sentences = [
    result.exam === undefined ? gradesText(result) : examText(result.exam, result.learned),
    recallText(result.recallRounds),
    `Nivel de la línea: ${LEVEL_NAMES[result.level]}.`,
  ];
  return sentences.filter((sentence) => sentence !== '').join(' ');
}

function gradesText({ learned, remembered, forgotten }: LineResult): string {
  const parts = [
    learned > 0 ? count(learned, 'nueva', 'nuevas') : '',
    remembered > 0 ? count(remembered, 'recordada', 'recordadas') : '',
    forgotten > 0 ? `${forgotten} para repasar pronto` : '',
  ].filter((part) => part !== '');
  return parts.length === 0 ? 'Línea completa.' : `Línea completa: ${parts.join(' · ')}.`;
}

function examText({ asked, correct, failed }: ExamResult, learned: number): string {
  const score = `Examen: ${correct} de ${asked} a la primera.`;
  const misses = failed.length === 0 ? '' : ` Fallaste ${failed.join(', ')}.`;
  const fresh = learned === 0 ? '' : ` Aprendiste ${count(learned, 'jugada nueva', 'jugadas nuevas')}.`;
  return `${score}${misses}${fresh}`;
}

function recallText(rounds: number | undefined): string {
  if (rounds === undefined) return '';
  return rounds === 1 ? 'La repetiste de memoria a la primera.' : `La repetiste de memoria en ${rounds} vueltas.`;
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

  open(session: DrillSessionKind): void {
    this.title.textContent = '';
    this.stats.textContent = '';
    this.moves.textContent = '';
    this.backButton.textContent = SESSION_LABELS[session].back;
    this.nextButton.textContent = SESSION_LABELS[session].next;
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
