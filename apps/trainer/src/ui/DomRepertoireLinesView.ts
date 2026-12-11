import { openingLabel } from '../openings/openingNames';
import type { LineItem, LinesMessage, LinesOverview, RepertoireLinesView } from '../openings/OpeningsPorts';
import { count } from './countText';
import { element, textElement } from './dom';
import { evaluationText } from './evaluationText';
import { LEVEL_NAMES, levelCountsText } from './masteryText';
import type { OpeningsScreens } from './OpeningsScreens';

function detailText({ userMoves, due }: LineItem): string {
  const moves = count(userMoves, 'jugada tuya', 'jugadas tuyas');
  return due === 0 ? moves : `${moves} · ${due} para repasar`;
}

/** Vista pasiva de las líneas de un repertorio, cada una con su nivel, sobre el DOM de index.html. */
export class DomRepertoireLinesView implements RepertoireLinesView {
  private readonly title = element('lines-title', HTMLElement);
  private readonly levels = element('lines-levels', HTMLParagraphElement);
  private readonly list = element('lines-list', HTMLOListElement);
  private readonly message = element('lines-message', HTMLParagraphElement);
  private readonly backButton = element('lines-back', HTMLButtonElement);
  private examHandler: (lineIndex: number) => void = () => undefined;

  constructor(private readonly screens: OpeningsScreens) {}

  onBack(handler: () => void): void {
    this.backButton.addEventListener('click', handler);
  }

  onExam(handler: (lineIndex: number) => void): void {
    this.examHandler = handler;
  }

  open(): void {
    this.title.textContent = '';
    this.levels.textContent = '';
    this.list.replaceChildren();
    this.screens.show('lines');
  }

  showLines({ summary, lines }: LinesOverview): void {
    this.message.hidden = true;
    this.title.textContent = openingLabel(summary.name);
    this.levels.textContent = `${count(summary.lines, 'línea', 'líneas')}: ${levelCountsText(summary.lineLevels)}`;
    this.list.replaceChildren(...lines.map((line) => this.row(line)));
  }

  showMessage(message: LinesMessage): void {
    this.message.hidden = false;
    this.message.dataset.kind = message.kind;
    this.message.textContent = message.kind === 'loading' ? 'Cargando las líneas…' : `Algo falló: ${message.message}`;
  }

  private row(line: LineItem): HTMLElement {
    const row = document.createElement('li');
    row.className = 'card line-row';
    const head = document.createElement('div');
    head.className = 'line-row-head';
    const chip = textElement('span', LEVEL_NAMES[line.level], 'level-chip');
    chip.dataset.level = line.level;
    head.append(chip, textElement('span', detailText(line), 'muted line-detail'));
    row.append(head, textElement('p', line.moves, 'line-moves'));
    if (line.evaluation !== undefined) {
      row.append(textElement('p', `Stockfish al final: ${evaluationText(line.evaluation)}`, 'muted line-evaluation'));
    }
    if (line.weakest !== undefined) {
      const { move, lapses } = line.weakest;
      row.append(textElement('p', `Más fallada: ${move} (${count(lapses, 'vez', 'veces')})`, 'line-weakest'));
    }
    row.append(this.examButton(line));
    return row;
  }

  /** Una línea nueva se aprende (con flechas); las demás, se examinan (sin flechas). */
  private examButton(line: LineItem): HTMLButtonElement {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = line.level === 'new' ? 'button button-secondary button-small' : 'button button-small';
    button.textContent = line.level === 'new' ? 'Aprender esta línea' : 'Examinarme';
    button.addEventListener('click', () => {
      this.examHandler(line.index);
    });
    return button;
  }
}
