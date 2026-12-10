import { readFileSync } from 'node:fs';
import { ChessJsPositionFactory, PgnRepertoireParser } from '@chess-trainer/adapters';
import { RepertoireBook, repertoireIdOf, type Color } from '@chess-trainer/core';
import { describe, expect, it } from 'vitest';

interface IndexEntry {
  readonly id: string;
  readonly name: string;
  readonly color: Color;
  readonly file: string;
}

const folder = new URL('../public/repertoires/', import.meta.url);
const index = JSON.parse(readFileSync(new URL('index.json', folder), 'utf8')) as IndexEntry[];

/** Los repertorios que trae la app se revisaron con Stockfish; esta prueba evita que se rompan al editarlos. */
describe('Repertorios incluidos', () => {
  it.each(index)('$name se lee sin errores ni conflictos', (entry) => {
    const parsed = new PgnRepertoireParser().parse(readFileSync(new URL(entry.file, folder), 'utf8'));
    const draft = { name: entry.name, color: entry.color, startFen: parsed.startFen, lines: parsed.lines };
    const book = RepertoireBook.compile({ ...draft, id: repertoireIdOf(draft), createdAt: '' }, new ChessJsPositionFactory());

    expect(parsed.skippedChapters).toBe(0);
    expect(book.conflicts).toEqual([]);
    expect(book.lines.length).toBeGreaterThanOrEqual(5);
    expect(book.cards.size).toBeGreaterThanOrEqual(20);
  });
});
