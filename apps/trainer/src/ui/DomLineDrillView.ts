import type { RepertoireSummary } from '@chess-trainer/core';
import { judgementMark } from '../openings/moveList';
import { openingLabel } from '../openings/openingNames';
import type { DrillSessionKind, DrillStatus, EvaluationBar, ExamResult, FlawJudgement, LineDrillView, LineResult } from '../openings/OpeningsPorts';
import { count } from './countText';
import { element } from './dom';
import { barLabel, evaluationText, scoreText } from './evaluationText';
import { formatDue } from './formatDue';
import { LEVEL_NAMES } from './masteryText';
import type { OpeningsScreens } from './OpeningsScreens';

type StatusKind = DrillStatus['kind'];
type StatusOf<K extends StatusKind> = Extract<DrillStatus, { kind: K }>;

const STATUS_TEXT: { readonly [K in StatusKind]: (status: StatusOf<K>) => string } = {
  loading: () => 'Preparando la línea…',
  learn: (status) => learnText(status),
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

/** Qué es la jugada del rival que castigas: con ?! basta aprovecharla; con ? o ??, castigarla. */
const FLAW_TEXT: Readonly<Record<FlawJudgement, { readonly name: string; readonly verb: string }>> = {
  inaccuracy: { name: 'una jugada dudosa', verb: 'aprovéchala' },
  mistake: { name: 'un error', verb: 'castígala' },
  blunder: { name: 'un error grave', verb: 'castígala' },
};

function learnText({ move, punish, flaw }: StatusOf<'learn'>): string {
  const own = flaw === undefined ? '' : ` Stockfish la marca con ${judgementMark(flaw)}, pero es la jugada de esta apertura.`;
  if (punish === undefined) return `Jugada nueva: ${move}. Juégala siguiendo la flecha.${own}`;
  const { name, verb } = FLAW_TEXT[punish.judgement];
  return `${punish.move}${judgementMark(punish.judgement)} es ${name}: ${verb} con ${move}, siguiendo la flecha.${own}`;
}

function lineDoneText(result: LineResult): string {
  const sentences = [
    result.exam === undefined ? gradesText(result) : examText(result.exam, result.learned),
    recallText(result.recallRounds),
    `Nivel de la línea: ${LEVEL_NAMES[result.level]}.`,
    result.evaluation === undefined ? '' : `Stockfish al final: ${evaluationText(result.evaluation)}.`,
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
  private readonly evalBar = element('drill-eval', HTMLDivElement);
  private readonly evalWhite = element('drill-eval-white', HTMLDivElement);
  private readonly evalLabel = element('drill-eval-label', HTMLSpanElement);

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
    this.showEvaluation(undefined);
    this.screens.show('drill');
  }

  showSummary(summary: RepertoireSummary): void {
    this.title.textContent = openingLabel(summary.name);
    this.stats.textContent = `${summary.due} para repasar · ${summary.fresh} nuevas · ${summary.learned} de ${summary.moves} aprendidas`;
  }

  showMoves(moves: string): void {
    this.moves.textContent = moves;
  }

  /** Oculta, la barra conserva su sitio: así el tablero no cambia de tamaño al aparecer o desaparecer. */
  showEvaluation(bar: EvaluationBar | undefined): void {
    this.evalBar.classList.toggle('is-off', bar === undefined);
    this.evalBar.classList.toggle('is-thinking', bar?.thinking === true);
    this.evalBar.setAttribute('aria-hidden', String(bar === undefined));
    if (bar === undefined) return;
    const { evaluation, orientation, thinking } = bar;
    this.evalBar.dataset.orientation = orientation;
    this.evalBar.dataset.leader = evaluation.whiteShare >= 0.5 ? 'white' : 'black';
    this.evalWhite.style.height = `${(evaluation.whiteShare * 100).toFixed(1)}%`;
    this.evalLabel.textContent = barLabel(evaluation.whiteScore);
    const source = thinking ? 'Stockfish está pensando' : 'Evaluación de Stockfish';
    this.evalBar.setAttribute('aria-label', `${source}: ${scoreText(evaluation.whiteScore)}`);
  }

  showStatus(status: DrillStatus): void {
    this.status.textContent = (STATUS_TEXT[status.kind] as (status: DrillStatus) => string)(status);
    this.status.dataset.kind = status.kind;
    this.nextButton.hidden = !NEXT_AVAILABLE.has(status.kind);
    this.learnMoreButton.hidden = !(status.kind === 'idle' && status.newLimitReached);
  }
}
