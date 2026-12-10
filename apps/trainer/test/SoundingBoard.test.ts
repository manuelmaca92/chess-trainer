import { ChessJsPositionFactory } from '@chess-trainer/adapters';
import { toUciMove, type Color, type UciMove } from '@chess-trainer/core';
import { describe, expect, it } from 'vitest';
import type { BoardState, BoardView } from '../src/board/BoardView';
import { SoundingBoard } from '../src/sound/SoundingBoard';
import type { MoveSound, MoveSounds } from '../src/sound/SoundPorts';
import { LocalStorageSoundPreference } from '../src/ui/LocalStorageSoundPreference';

const positions = new ChessJsPositionFactory();
const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

class FakeBoard implements BoardView {
  readonly renders: BoardState[] = [];
  handler: ((move: UciMove) => void) | undefined;

  render(state: BoardState): void {
    this.renders.push(state);
  }

  onMove(handler: (move: UciMove) => void): void {
    this.handler = handler;
  }
}

class FakeSounds implements MoveSounds {
  readonly played: MoveSound[] = [];

  play(sound: MoveSound): void {
    this.played.push(sound);
  }
}

function stateOf(fen: string, lastMove?: string, orientation: Color = 'white'): BoardState {
  const position = positions.fromFen(fen);
  const base = { fen, orientation, turn: position.sideToMove, check: position.isInCheck(), legalMoves: [] };
  return lastMove === undefined ? base : { ...base, lastMove: toUciMove(lastMove) };
}

const after = (fen: string, move: string): string => positions.fromFen(fen).play(toUciMove(move)).fen;

function setUp(): { board: SoundingBoard; inner: FakeBoard; sounds: FakeSounds } {
  const inner = new FakeBoard();
  const sounds = new FakeSounds();
  return { board: new SoundingBoard(inner, positions, sounds), inner, sounds };
}

/** Dibuja la posición y luego la jugada hecha en ella; devuelve lo que sonó. */
function soundOfMove(fen: string, move: string, orientation: Color = 'white'): MoveSound[] {
  const { board, sounds } = setUp();
  board.render(stateOf(fen, undefined, orientation));
  board.render(stateOf(after(fen, move), move, orientation));
  return sounds.played;
}

describe('SoundingBoard', () => {
  it('dibuja lo mismo que el tablero que envuelve y le pasa las jugadas del usuario', () => {
    const { board, inner } = setUp();
    const moves: UciMove[] = [];
    board.onMove((move) => moves.push(move));
    board.render(stateOf(START));
    inner.handler?.(toUciMove('e2e4'));

    expect(inner.renders).toEqual([stateOf(START)]);
    expect(moves).toEqual(['e2e4']);
  });

  it('tus jugadas y las del rival suenan distinto', () => {
    expect(soundOfMove(START, 'e2e4')).toEqual(['move']);
    expect(soundOfMove(START, 'e2e4', 'black')).toEqual(['opponent-move']);
  });

  it('captura, enroque y coronación tienen su propio sonido', () => {
    expect(soundOfMove('4k3/8/8/3p4/4P3/8/8/4K3 w - - 0 1', 'e4d5')).toEqual(['capture']);
    expect(soundOfMove('r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1', 'e1g1')).toEqual(['castle']);
    expect(soundOfMove('8/P6k/8/8/8/8/8/K7 w - - 0 1', 'a7a8q')).toEqual(['promotion']);
  });

  it('el jaque manda sobre lo demás, aunque la jugada también capture', () => {
    expect(soundOfMove('4k3/8/8/8/8/8/8/R3K3 w - - 0 1', 'a1a8')).toEqual(['check']);
    expect(soundOfMove('3qk3/8/8/8/8/8/8/3RK3 w - - 0 1', 'd1d8')).toEqual(['check']);
  });

  it('no suena lo que no es una jugada: el primer dibujo, otro puzzle, volver atrás o redibujar lo mismo', () => {
    const { board, sounds } = setUp();
    const afterE4 = after(START, 'e2e4');
    board.render(stateOf(afterE4, 'e2e4'));
    board.render(stateOf(afterE4, 'e2e4'));
    board.render(stateOf('4k3/8/8/3p4/4P3/8/8/4K3 w - - 0 1', 'e7e5'));
    board.render(stateOf(START));

    expect(sounds.played).toEqual([]);
  });

  it('la jugada del rival que abre un puzzle suena después de dibujar la posición inicial', () => {
    const { board, sounds } = setUp();
    const afterE4 = after(START, 'e2e4');
    board.render(stateOf(afterE4, undefined, 'white'));
    board.render(stateOf(after(afterE4, 'd7d5'), 'd7d5', 'white'));

    expect(sounds.played).toEqual(['opponent-move']);
  });
});

describe('LocalStorageSoundPreference', () => {
  it('el sonido empieza activado y se recuerda si lo silencias', () => {
    const saved = new Map<string, string>();
    const storage = { getItem: (key: string) => saved.get(key) ?? null, setItem: (key: string, value: string) => void saved.set(key, value) };
    const preference = new LocalStorageSoundPreference(storage);

    expect(preference.enabled).toBe(true);
    preference.setEnabled(false);
    expect(new LocalStorageSoundPreference(storage).enabled).toBe(false);
  });

  it('sin almacenamiento disponible, la preferencia vale mientras la app siga abierta', () => {
    const broken = {
      getItem: (): string | null => {
        throw new Error('modo privado');
      },
      setItem: (): void => {
        throw new Error('modo privado');
      },
    };
    const preference = new LocalStorageSoundPreference(broken);

    expect(preference.enabled).toBe(true);
    preference.setEnabled(false);
    expect(preference.enabled).toBe(false);
  });
});
