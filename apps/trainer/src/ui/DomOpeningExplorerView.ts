import type { Color, LibraryEntry } from '@chess-trainer/core';
import type { ExplorerList, ExplorerMessage, OpeningExplorerView, OpeningPreview } from '../openings/OpeningsPorts';
import { element, textElement } from './dom';
import { DomOpeningPreview } from './DomOpeningPreview';
import { COLOR_NAMES, openingRow } from './openingItems';
import type { OpeningsScreens } from './OpeningsScreens';

const MESSAGE_TEXT: Readonly<Record<ExplorerMessage['kind'], string>> = {
  loading: 'Cargando las aperturas…',
  working: 'Armando el repertorio…',
  ready: '',
  error: '',
};

function summaryText({ color, query, items, total }: ExplorerList): string {
  if (query.trim() === '') return `${total} aperturas que suelen elegir las ${COLOR_NAMES[color]}, de la más estudiada a la menos. Toca una para ver sus variantes.`;
  if (total === 0) return 'No hay aperturas con ese nombre. Prueba en inglés ("Sicilian") o con el código ECO ("B90").';
  if (total > items.length) return `${total} aperturas; se muestran las primeras ${items.length}. Escribe más para afinar.`;
  return total === 1 ? '1 apertura.' : `${total} aperturas.`;
}

/** Vista pasiva del explorador de aperturas sobre el DOM de index.html: lista con filtro y ficha de cada una. */
export class DomOpeningExplorerView implements OpeningExplorerView {
  private readonly segments = [...document.querySelectorAll<HTMLButtonElement>('.explorer .segment')];
  private readonly search = element('explorer-search', HTMLInputElement);
  private readonly listMessage = element('explorer-message', HTMLParagraphElement);
  private readonly starters = element('explorer-starters', HTMLDivElement);
  private readonly summary = element('explorer-summary', HTMLParagraphElement);
  private readonly results = element('explorer-results', HTMLUListElement);
  private readonly detailMessage = element('detail-message', HTMLParagraphElement);
  private openHandler: (name: string) => void = () => undefined;
  private learnHandler: (name: string, color: Color) => void = () => undefined;
  private starterHandler: (entryId: string) => void = () => undefined;
  private readonly preview = new DomOpeningPreview(
    (name) => {
      this.openHandler(name);
    },
    (name, color) => {
      this.learnHandler(name, color);
    },
  );
  private onDetail = false;

  constructor(private readonly screens: OpeningsScreens) {}

  onColorChange(handler: (color: Color) => void): void {
    for (const segment of this.segments) {
      segment.addEventListener('click', () => {
        handler(segment.dataset.color === 'black' ? 'black' : 'white');
      });
    }
  }

  onSearch(handler: (query: string) => void): void {
    this.search.addEventListener('input', () => {
      handler(this.search.value);
    });
  }

  onOpen(handler: (name: string) => void): void {
    this.openHandler = handler;
  }

  onLearn(handler: (name: string, color: Color) => void): void {
    this.learnHandler = handler;
  }

  onLearnStarter(handler: (entryId: string) => void): void {
    this.starterHandler = handler;
  }

  onBack(handler: () => void): void {
    element('detail-back', HTMLButtonElement).addEventListener('click', handler);
  }

  showList(list: ExplorerList): void {
    this.onDetail = false;
    for (const segment of this.segments) segment.setAttribute('aria-pressed', String(segment.dataset.color === list.color));
    this.starters.replaceChildren(...this.startersOf(list.starters));
    this.starters.hidden = list.starters.length === 0;
    this.summary.textContent = summaryText(list);
    this.results.replaceChildren(...list.items.map((item) => openingRow(item, this.openHandler)));
  }

  showPreview(preview: OpeningPreview): void {
    this.onDetail = true;
    this.detailMessage.hidden = true;
    this.screens.show('detail');
    this.preview.show(preview);
  }

  showMessage(message: ExplorerMessage): void {
    const target = this.onDetail ? this.detailMessage : this.listMessage;
    const text = message.kind === 'error' ? message.message : MESSAGE_TEXT[message.kind];
    target.hidden = text === '';
    target.dataset.kind = message.kind;
    target.textContent = text;
  }

  private startersOf(entries: readonly LibraryEntry[]): HTMLElement[] {
    if (entries.length === 0) return [];
    const buttons = entries.map((entry) => {
      const choice = document.createElement('button');
      choice.type = 'button';
      choice.className = 'level';
      choice.append(textElement('strong', entry.name), textElement('span', entry.description));
      choice.addEventListener('click', () => {
        this.starterHandler(entry.id);
      });
      return choice;
    });
    return [textElement('h3', 'Repertorios listos', 'section-title'), textElement('p', 'Más completos, revisados con Stockfish.', 'muted'), ...buttons];
  }
}
