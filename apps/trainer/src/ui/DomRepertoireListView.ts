import type { Color, ImportResult, RepertoireSummary } from '@chess-trainer/core';
import type { ImportRequest, LibraryMessage, RepertoireListView } from '../openings/OpeningsPorts';
import { openingLabel } from '../openings/openingNames';
import { count } from './countText';
import { element, textElement } from './dom';
import { levelCountsText } from './masteryText';
import type { OpeningsScreens } from './OpeningsScreens';

const COLOR_LABELS: Readonly<Record<Color, string>> = { white: '♔ Con blancas', black: '♚ Con negras' };

type MessageKind = LibraryMessage['kind'];
type MessageOf<K extends MessageKind> = Extract<LibraryMessage, { kind: K }>;

const MESSAGE_TEXT: { readonly [K in MessageKind]: (message: MessageOf<K>) => string } = {
  working: () => 'Guardando el repertorio…',
  added: ({ result }) => addedText(result),
  removed: ({ name }) => `Se eliminó "${openingLabel(name)}".`,
  error: ({ message }) => message,
};

function addedText({ summary, skippedChapters }: ImportResult): string {
  const notes = [
    `Listo: "${openingLabel(summary.name)}", ${count(summary.lines, 'línea', 'líneas')} y ${count(summary.moves, 'jugada tuya', 'jugadas tuyas')}.`,
    skippedText(skippedChapters),
    summary.conflicts > 0
      ? `En ${count(summary.conflicts, 'posición', 'posiciones')} había dos jugadas tuyas distintas: se usó la primera.`
      : '',
  ];
  return notes.filter(Boolean).join(' ');
}

function skippedText(skipped: number): string {
  if (skipped === 0) return '';
  return skipped === 1
    ? 'Se omitió 1 capítulo de otra variante o que empieza en otra posición.'
    : `Se omitieron ${skipped} capítulos de otra variante o que empiezan en otra posición.`;
}

function trainLabel(summary: RepertoireSummary): string {
  if (summary.due > 0) return `Repasar (${summary.due})`;
  return summary.fresh > 0 ? 'Aprender' : 'Abrir';
}

/** Vista pasiva de la lista de repertorios y de la importación, sobre el DOM de index.html. */
export class DomRepertoireListView implements RepertoireListView {
  private readonly list = element('repertoires', HTMLDivElement);
  private readonly form = element('import-form', HTMLFormElement);
  private readonly pgn = element('import-pgn', HTMLTextAreaElement);
  private readonly file = element('import-file', HTMLInputElement);
  private readonly name = element('import-name', HTMLInputElement);
  private readonly message = element('library-message', HTMLParagraphElement);
  private trainHandler: (id: string) => void = () => undefined;
  private linesHandler: (id: string) => void = () => undefined;
  private removeHandler: (id: string) => void = () => undefined;

  constructor(private readonly screens: OpeningsScreens) {
    this.file.addEventListener('change', () => void this.loadFile());
  }

  onTrain(handler: (repertoireId: string) => void): void {
    this.trainHandler = handler;
  }

  onShowLines(handler: (repertoireId: string) => void): void {
    this.linesHandler = handler;
  }

  onRemove(handler: (repertoireId: string) => void): void {
    this.removeHandler = handler;
  }

  onImport(handler: (request: ImportRequest) => void): void {
    this.form.addEventListener('submit', (event) => {
      event.preventDefault();
      handler({ pgn: this.pgn.value, name: this.name.value, color: this.selectedColor() });
    });
  }

  open(): void {
    this.message.hidden = true;
    this.screens.show('list');
  }

  showRepertoires(repertoires: readonly RepertoireSummary[]): void {
    const empty = textElement('p', 'Aún no tienes repertorios: elige una apertura aquí abajo, con blancas o con negras.', 'muted empty');
    this.list.replaceChildren(...(repertoires.length === 0 ? [empty] : repertoires.map((summary) => this.card(summary))));
  }

  showMessage(message: LibraryMessage): void {
    this.message.hidden = false;
    this.message.dataset.kind = message.kind;
    this.message.textContent = (MESSAGE_TEXT[message.kind] as (message: LibraryMessage) => string)(message);
    if (message.kind === 'added') this.form.reset();
  }

  private card(summary: RepertoireSummary): HTMLElement {
    const card = document.createElement('article');
    card.className = 'card repertoire';
    card.dataset.color = summary.color;
    const progress = document.createElement('progress');
    progress.max = summary.moves;
    progress.value = summary.learned;
    progress.setAttribute('aria-label', `${summary.learned} de ${summary.moves} jugadas aprendidas de memoria`);
    const label = openingLabel(summary.name);
    card.append(textElement('span', COLOR_LABELS[summary.color], 'badge'), textElement('h3', label));
    if (label !== summary.name) card.append(textElement('p', summary.name, 'muted repertoire-original'));
    card.append(
      progress,
      textElement('p', `${summary.learned} de ${count(summary.moves, 'jugada tuya aprendida', 'jugadas tuyas aprendidas')} de memoria`, 'muted'),
      textElement('p', `${count(summary.lines, 'línea', 'líneas')}: ${levelCountsText(summary.lineLevels)}`, 'muted'),
      this.cardActions(summary),
    );
    if (summary.due > 0) card.append(textElement('span', `${summary.due} para repasar`, 'due-chip'));
    return card;
  }

  private cardActions(summary: RepertoireSummary): HTMLElement {
    const actions = document.createElement('div');
    actions.className = 'actions';
    const train = button(trainLabel(summary), 'button', () => {
      this.trainHandler(summary.id);
    });
    const lines = button('Líneas', 'button button-secondary button-small', () => {
      this.linesHandler(summary.id);
    });
    const remove = button('Eliminar', 'button button-secondary button-small', () => {
      if (window.confirm(`¿Eliminar "${summary.name}" y todo su progreso? No se puede deshacer.`)) this.removeHandler(summary.id);
    });
    actions.append(train, lines, remove);
    return actions;
  }

  private selectedColor(): Color {
    const checked = this.form.querySelector<HTMLInputElement>('input[name="import-color"]:checked');
    return checked?.value === 'black' ? 'black' : 'white';
  }

  private async loadFile(): Promise<void> {
    const file = this.file.files?.[0];
    if (file === undefined) return;
    this.pgn.value = await file.text();
    if (this.name.value.trim() === '') this.name.value = file.name.replace(/\.pgn$/i, '');
  }
}

function button(text: string, className: string, onClick: () => void): HTMLButtonElement {
  const created = document.createElement('button');
  created.type = 'button';
  created.className = className;
  created.textContent = text;
  created.addEventListener('click', onClick);
  return created;
}
