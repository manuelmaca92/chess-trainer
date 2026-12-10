import type { Color } from '@chess-trainer/core';
import type { OpeningItem } from '../openings/OpeningsPorts';
import { textElement } from './dom';

export const COLOR_PIECES: Readonly<Record<Color, string>> = { white: '♔', black: '♚' };
export const COLOR_NAMES: Readonly<Record<Color, string>> = { white: 'blancas', black: 'negras' };

export function linesText(lines: number): string {
  return lines === 1 ? '1 línea' : `${lines.toLocaleString('es-CO')} líneas`;
}

/** Una fila de la lista de aperturas: nombre en español, el del catálogo si es otro, ECO y cuántas líneas reúne. */
export function openingRow(item: OpeningItem, onOpen: (name: string) => void): HTMLLIElement {
  const row = document.createElement('li');
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'opening-row';
  button.setAttribute('aria-label', `${item.label}, ${item.eco}, ${linesText(item.lines)}, la suelen elegir las ${COLOR_NAMES[item.color]}`);
  const text = document.createElement('span');
  text.className = 'opening-text';
  text.append(textElement('span', item.label, 'opening-name'));
  if (item.label !== item.name) text.append(textElement('span', item.name, 'opening-original'));
  text.append(textElement('span', `${item.eco} · ${linesText(item.lines)}`, 'opening-meta'));
  button.append(textElement('span', COLOR_PIECES[item.color], `opening-piece opening-piece-${item.color}`), text, textElement('span', '›', 'opening-chevron'));
  button.addEventListener('click', () => {
    onOpen(item.name);
  });
  row.append(button);
  return row;
}
