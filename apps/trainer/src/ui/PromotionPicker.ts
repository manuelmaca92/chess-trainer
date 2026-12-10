import { promotionLetter, type UciMove } from '@chess-trainer/core';
import { textElement } from './dom';

const PIECES: Readonly<Record<string, { readonly symbol: string; readonly name: string }>> = {
  q: { symbol: '♛', name: 'Dama' },
  r: { symbol: '♜', name: 'Torre' },
  b: { symbol: '♝', name: 'Alfil' },
  n: { symbol: '♞', name: 'Caballo' },
};

/** Pregunta a qué pieza coronar. Cerrar el diálogo sin elegir cancela la jugada. */
export class PromotionPicker {
  constructor(private readonly dialog: HTMLDialogElement) {}

  choose(candidates: readonly UciMove[]): Promise<UciMove | undefined> {
    return new Promise((resolve) => {
      const buttons = candidates.map((move) => this.optionButton(move, resolve));
      this.dialog.replaceChildren(textElement('p', 'Coronar a…', 'promotion-title'), ...buttons);
      this.dialog.addEventListener('close', () => {
        resolve(undefined);
      }, { once: true });
      this.dialog.showModal();
    });
  }

  private optionButton(move: UciMove, resolve: (move: UciMove) => void): HTMLButtonElement {
    const piece = PIECES[promotionLetter(move)];
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'promotion-option';
    button.textContent = piece?.symbol ?? move;
    button.setAttribute('aria-label', piece?.name ?? move);
    button.addEventListener('click', () => {
      resolve(move);
      this.dialog.close();
    });
    return button;
  }
}
