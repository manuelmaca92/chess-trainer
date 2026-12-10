import type { GameStatus, PlayerProfile } from '@chess-trainer/core';
import type { GamesMessage, GamesView } from '../games/GamesPorts';
import { element, textElement } from './dom';
import { count, dateLabel } from './games/gamesFormat';
import { renderProfile } from './games/ProfileRenderer';

type MessageKind = GamesMessage['kind'];
type MessageOf<K extends MessageKind> = Extract<GamesMessage, { kind: K }>;

const MESSAGE_TEXT: { readonly [K in MessageKind]: (message: MessageOf<K>) => string } = {
  importing: ({ username }) => `Buscando las partidas de ${username} en Chess.com…`,
  imported: ({ added, total }) =>
    added === 0 ? 'No hay partidas nuevas.' : `Listo: ${count(added, 'partida nueva', 'partidas nuevas')}. Cuentan las ${total} más recientes.`,
  'starting-engine': () => 'Arrancando Stockfish…',
  analyzing: ({ current, total, puzzles }) =>
    `Analizando la partida ${current} de ${total}${puzzles > 0 ? ` · ${count(puzzles, 'puzzle nuevo', 'puzzles nuevos')}` : ''}. Deja la app abierta.`,
  pausing: () => 'Pausando… lo ya analizado queda guardado.',
  analyzed: ({ analyzed, puzzles, remaining }) => analyzedText(analyzed, puzzles, remaining),
  error: ({ message }) => message,
};

function analyzedText(analyzed: number, puzzles: number, remaining: number): string {
  const done = `${count(analyzed, 'partida analizada', 'partidas analizadas')} y ${count(puzzles, 'puzzle nuevo', 'puzzles nuevos')} en la pestaña Puzzles.`;
  return remaining > 0 ? `En pausa: ${done} Faltan ${remaining}.` : `Listo: ${done}`;
}

function statusText(status: GameStatus): string {
  if (status.account === undefined) return '';
  const parts = [
    `${status.account.username}: ${count(status.games, 'partida', 'partidas')}`,
    `${status.analyzed} analizadas`,
    count(status.ownPuzzles, 'puzzle tuyo', 'puzzles tuyos'),
    `actualizado el ${dateLabel(status.account.importedAt)}`,
  ];
  return parts.join(' · ');
}

/** Vista pasiva de "Mi juego" sobre el DOM de index.html. */
export class DomGamesView implements GamesView {
  private readonly form = element('games-form', HTMLFormElement);
  private readonly username = element('games-username', HTMLInputElement);
  private readonly status = element('games-status', HTMLParagraphElement);
  private readonly analyze = element('games-analyze', HTMLButtonElement);
  private readonly pause = element('games-pause', HTMLButtonElement);
  private readonly progress = element('games-progress', HTMLProgressElement);
  private readonly message = element('games-message', HTMLParagraphElement);
  private readonly profile = element('games-profile', HTMLDivElement);

  onImport(handler: (username: string) => void): void {
    this.form.addEventListener('submit', (event) => {
      event.preventDefault();
      handler(this.username.value);
    });
  }

  onAnalyze(handler: () => void): void {
    this.analyze.addEventListener('click', handler);
  }

  onPause(handler: () => void): void {
    this.pause.addEventListener('click', handler);
  }

  showStatus(status: GameStatus, analyzing: boolean): void {
    if (status.account !== undefined && this.username.value === '') this.username.value = status.account.username;
    this.status.textContent = statusText(status);
    this.analyze.hidden = analyzing || status.pending === 0;
    this.analyze.textContent = `Analizar ${count(status.pending, 'partida', 'partidas')}`;
    this.pause.hidden = !analyzing;
    this.progress.hidden = !analyzing;
    this.form.querySelector('button')?.toggleAttribute('disabled', analyzing);
  }

  showMessage(message: GamesMessage): void {
    const text = MESSAGE_TEXT[message.kind] as (message: GamesMessage) => string;
    this.message.textContent = text(message);
    this.message.hidden = false;
    this.message.dataset.kind = message.kind;
    if (message.kind === 'analyzing') {
      this.progress.max = message.total;
      this.progress.value = message.current - 1;
    }
  }

  showProfile(profile: PlayerProfile | undefined): void {
    this.profile.replaceChildren(...(profile === undefined ? [emptyState()] : renderProfile(profile)));
  }
}

function emptyState(): HTMLElement {
  return textElement(
    'p',
    'Escribe tu usuario de Chess.com para traer tus últimas partidas. Luego Stockfish las analiza aquí, en tu celular, para mostrarte en qué fallas y crear puzzles con tus propios errores.',
    'muted',
  );
}
