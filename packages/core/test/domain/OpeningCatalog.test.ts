import { describe, expect, it } from 'vitest';
import { OpeningCatalog, choosingColorOf, parentNameOf, toUciMove, type NamedOpening } from '../../src/index';

function opening(eco: string, name: string, moves: string): NamedOpening {
  return { eco, name, moves: moves.split(' ').map(toUciMove) };
}

const SICILIAN = opening('B20', 'Sicilian Defense', 'e2e4 c7c5');
const ALAPIN = opening('B22', 'Sicilian Defense: Alapin Variation', 'e2e4 c7c5 c2c3');
const NAJDORF = opening('B90', 'Sicilian Defense: Najdorf Variation', 'e2e4 c7c5 g1f3 d7d6 d2d4 c5d4 f3d4 g8f6 b1c3 a7a6');
const ENGLISH_ATTACK = opening('B90', 'Sicilian Defense: Najdorf Variation, English Attack', 'e2e4 c7c5 g1f3 d7d6 d2d4 c5d4 f3d4 g8f6 b1c3 a7a6 c1e3');
const DRAGON_YUGOSLAV = opening('B76', 'Sicilian Defense: Dragon Variation, Yugoslav Attack', 'e2e4 c7c5 g1f3 d7d6 d2d4 c5d4 f3d4 g8f6 b1c3 g7g6 c1e3 f8g7 f2f3');
const ITALIAN = opening('C50', 'Italian Game', 'e2e4 e7e5 g1f3 b8c6 f1c4');

const catalog = OpeningCatalog.of([SICILIAN, ALAPIN, NAJDORF, ENGLISH_ATTACK, DRAGON_YUGOSLAV, ITALIAN]);

describe('parentNameOf', () => {
  it('sube de subvariante a variante y de variante a familia', () => {
    expect(parentNameOf('Sicilian Defense: Najdorf Variation, English Attack')).toBe('Sicilian Defense: Najdorf Variation');
    expect(parentNameOf('Sicilian Defense: Najdorf Variation')).toBe('Sicilian Defense');
    expect(parentNameOf('Polish Opening, with d5')).toBe('Polish Opening');
    expect(parentNameOf("King's Gambit Accepted")).toBe("King's Gambit");
    expect(parentNameOf("King's Gambit Accepted: Bishop's Gambit")).toBe("King's Gambit Accepted");
    expect(parentNameOf('Sicilian Defense')).toBeUndefined();
  });
});

describe('choosingColorOf', () => {
  const moves = (text: string) => text.split(' ').map(toUciMove);

  it('una defensa la elige el negro y una apertura, partida, ataque o sistema, el blanco', () => {
    expect(choosingColorOf("King's Indian Defense", moves('d2d4 g8f6 c2c4 g7g6 b1c3'))).toBe('black');
    expect(choosingColorOf('Ruy Lopez: Berlin Defense', moves('e2e4 e7e5 g1f3 b8c6 f1b5 g8f6'))).toBe('black');
    expect(choosingColorOf('Four Knights Game', moves('e2e4 e7e5 g1f3 b8c6 b1c3 g8f6'))).toBe('white');
    expect(choosingColorOf('Colle System', moves('d2d4 d7d5 g1f3 g8f6 e2e3 e7e6'))).toBe('white');
  });

  it('un gambito, y aceptarlo o rehusarlo, lo decide quien hace la última jugada', () => {
    expect(choosingColorOf("King's Gambit", moves('e2e4 e7e5 f2f4'))).toBe('white');
    expect(choosingColorOf("King's Gambit Accepted", moves('e2e4 e7e5 f2f4 e5f4'))).toBe('black');
    expect(choosingColorOf('Englund Gambit', moves('d2d4 e7e5'))).toBe('black');
    expect(choosingColorOf('Englund Gambit Declined', moves('d2d4 e7e5 d4d5'))).toBe('white');
    expect(choosingColorOf('Albin Countergambit', moves('d2d4 d7d5 c2c4 e7e5'))).toBe('black');
  });

  it('si el nombre no lo dice, la elige quien hace la última jugada', () => {
    expect(choosingColorOf('Sicilian Defense: Najdorf Variation', moves('e2e4 c7c5 g1f3 d7d6 d2d4 c5d4 f3d4 g8f6 b1c3 a7a6'))).toBe('black');
    expect(choosingColorOf('Sicilian Defense: Alapin Variation', moves('e2e4 c7c5 c2c3'))).toBe('white');
  });
});

describe('OpeningCatalog', () => {
  it('cada apertura reúne todas sus subvariantes, y las familias van de la más estudiada a la menos', () => {
    expect(catalog.families().map((group) => [group.name, group.openings.length])).toEqual([
      ['Sicilian Defense', 5],
      ['Italian Game', 1],
    ]);
    expect(catalog.get('Sicilian Defense: Najdorf Variation')?.openings).toEqual([NAJDORF, ENGLISH_ATTACK]);
  });

  it('el color de una apertura es el de quien la elige: quien hace la última jugada de su línea principal', () => {
    expect(catalog.get('Sicilian Defense')?.color).toBe('black');
    expect(catalog.get('Sicilian Defense: Alapin Variation')?.color).toBe('white');
    expect(catalog.get('Italian Game')?.color).toBe('white');
    expect(catalog.get('Sicilian Defense')?.main).toBe(SICILIAN);
  });

  it('un gambito reúne sus líneas aceptado y rehusado, que también son familias de quien responde', () => {
    const gambits = OpeningCatalog.of([
      opening('C30', "King's Gambit", 'e2e4 e7e5 f2f4'),
      opening('C33', "King's Gambit Accepted", 'e2e4 e7e5 f2f4 e5f4'),
      opening('C30', "King's Gambit Declined: Classical Variation", 'e2e4 e7e5 f2f4 f8c5'),
    ]);

    expect(gambits.get("King's Gambit")?.openings).toHaveLength(3);
    expect(gambits.variationsOf("King's Gambit").map((group) => group.name)).toEqual(["King's Gambit Accepted", "King's Gambit Declined"]);
    expect(gambits.families().map((group) => [group.name, group.color])).toEqual([
      ["King's Gambit", 'white'],
      ["King's Gambit Accepted", 'black'],
      ["King's Gambit Declined", 'black'],
    ]);
    expect(gambits.get("King's Gambit Declined: Classical Variation")?.family).toBe("King's Gambit Declined");
  });

  it('la línea principal es la del nombre exacto, aunque haya otra más corta con un nombre más concreto', () => {
    const kid = OpeningCatalog.of([
      opening('E61', "King's Indian Defense: Fianchetto Variation, Immediate Fianchetto", 'd2d4 g8f6 c2c4 g7g6 g2g3'),
      opening('E61', "King's Indian Defense", 'd2d4 g8f6 c2c4 g7g6 b1c3'),
    ]).get("King's Indian Defense");

    expect(kid?.main.name).toBe("King's Indian Defense");
    expect(kid?.color).toBe('black');
  });

  it('una variante existe aunque el catálogo solo traiga sus subvariantes', () => {
    const dragon = catalog.get('Sicilian Defense: Dragon Variation');

    expect(dragon?.main).toBe(DRAGON_YUGOSLAV);
    expect(dragon?.family).toBe('Sicilian Defense');
    expect(catalog.variationsOf('Sicilian Defense').map((group) => group.name)).toEqual([
      'Sicilian Defense: Najdorf Variation',
      'Sicilian Defense: Alapin Variation',
      'Sicilian Defense: Dragon Variation',
    ]);
  });

  it('para armar el repertorio, primero las líneas de nombre más general y más cortas', () => {
    expect(catalog.linesOf('Sicilian Defense').map((moves) => moves.length)).toEqual([2, 3, 10, 11, 13]);
    expect(catalog.linesOf('Desconocida')).toEqual([]);
  });

  it('busca entre todas las aperturas con nombre, también las variantes', () => {
    expect(catalog.all().map((group) => group.name)).toContain('Sicilian Defense: Najdorf Variation, English Attack');
    expect(catalog.all()).toHaveLength(7);
  });
});
