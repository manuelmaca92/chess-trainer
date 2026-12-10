import { Chessground } from 'chessground';
import type { Api } from 'chessground/api';
import type { Key } from 'chessground/types';
import { oppositeColor, type Color } from '@chess-trainer/core';
import type { OpeningPreview } from '../openings/OpeningsPorts';
import { element } from './dom';
import { COLOR_NAMES, COLOR_PIECES, linesText, openingRow } from './openingItems';

/** La ficha de una apertura: tablero de solo lectura con su posición, sus jugadas, cómo aprenderla y sus variantes. */
export class DomOpeningPreview {
  private readonly title = element('detail-title', HTMLHeadingElement);
  private readonly original = element('detail-original', HTMLParagraphElement);
  private readonly color = element('detail-color', HTMLSpanElement);
  private readonly boardElement = element('detail-board', HTMLDivElement);
  private readonly moves = element('detail-moves', HTMLParagraphElement);
  private readonly meta = element('detail-meta', HTMLParagraphElement);
  private readonly learn = element('detail-learn', HTMLButtonElement);
  private readonly learnOther = element('detail-learn-other', HTMLButtonElement);
  private readonly variationsSection = element('detail-variations-section', HTMLElement);
  private readonly variations = element('detail-variations', HTMLUListElement);
  private board: Api | undefined;
  private shown: OpeningPreview | undefined;

  constructor(
    private readonly onOpen: (name: string) => void,
    onLearn: (name: string, color: Color) => void,
  ) {
    const learnWith = (other: boolean) => () => {
      if (this.shown === undefined) return;
      const suggested = this.shown.item.color;
      onLearn(this.shown.item.name, other ? oppositeColor(suggested) : suggested);
    };
    this.learn.addEventListener('click', learnWith(false));
    this.learnOther.addEventListener('click', learnWith(true));
  }

  /** Se llama con la pantalla ya visible: chessground mide el tablero al dibujarlo. */
  show(preview: OpeningPreview): void {
    const { item } = preview;
    this.shown = preview;
    this.title.textContent = item.label;
    this.original.textContent = item.label === item.name ? '' : item.name;
    this.original.hidden = item.label === item.name;
    this.color.textContent = `${COLOR_PIECES[item.color]} La suelen elegir las ${COLOR_NAMES[item.color]}`;
    this.moves.textContent = preview.moves;
    this.meta.textContent = `${item.eco} · ${linesText(item.lines)} en el catálogo: la principal y sus subvariantes.`;
    this.learn.textContent = `Aprender con ${COLOR_NAMES[item.color]}`;
    this.learnOther.textContent = `Con ${COLOR_NAMES[oppositeColor(item.color)]}`;
    this.variations.replaceChildren(...preview.variations.map((variation) => openingRow(variation, this.onOpen)));
    this.variationsSection.hidden = preview.variations.length === 0;
    this.drawBoard(preview);
  }

  private drawBoard({ fen, lastMove, item }: OpeningPreview): void {
    const config = {
      fen,
      orientation: item.color,
      lastMove: [lastMove.slice(0, 2) as Key, lastMove.slice(2, 4) as Key],
    };
    if (this.board === undefined) {
      this.board = Chessground(this.boardElement, { ...config, viewOnly: true, coordinates: true, animation: { enabled: false } });
      return;
    }
    this.board.set(config);
    this.board.redrawAll();
  }
}
