import { IllegalMoveError, type ChessPositionFactory, type MoveDetails } from '@chess-trainer/core';
import type { BoardState } from '../board/BoardView';
import type { MoveSound } from './SoundPorts';

/**
 * El sonido de pasar de un tablero a otro, o undefined si no es una jugada: el primer dibujo, un
 * cambio de puzzle o volver atrás tras un error también redibujan el tablero y no deben sonar.
 * Solo suena si la última jugada, hecha en el tablero anterior, da exactamente el nuevo.
 */
export function moveSoundBetween(
  previous: BoardState | undefined,
  next: BoardState,
  positions: ChessPositionFactory,
): MoveSound | undefined {
  if (previous === undefined || next.lastMove === undefined) return undefined;
  const transition = playedBetween(previous, next, positions);
  return transition === undefined ? undefined : soundOf(transition.details, transition.mover === next.orientation);
}

interface Transition {
  readonly details: MoveDetails;
  readonly mover: BoardState['turn'];
}

function playedBetween(previous: BoardState, next: BoardState, positions: ChessPositionFactory): Transition | undefined {
  const move = next.lastMove;
  if (move === undefined) return undefined;
  try {
    const before = positions.fromFen(previous.fen);
    if (before.play(move).fen !== next.fen) return undefined;
    return { details: before.describe(move), mover: before.sideToMove };
  } catch (error) {
    if (error instanceof IllegalMoveError) return undefined;
    throw error;
  }
}

function soundOf(details: MoveDetails, ownMove: boolean): MoveSound {
  if (details.givesCheck) return 'check';
  if (details.promotion !== undefined) return 'promotion';
  if (details.captured !== undefined) return 'capture';
  if (details.san.startsWith('O-O')) return 'castle';
  return ownMove ? 'move' : 'opponent-move';
}
