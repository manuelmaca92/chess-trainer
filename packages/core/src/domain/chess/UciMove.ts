declare const uciMoveBrand: unique symbol;

/** Jugada en notación UCI (e2e4, e7e8q). El "brand" impide confundirla con cualquier texto. */
export type UciMove = string & { readonly [uciMoveBrand]: true };

const UCI_MOVE_PATTERN = /^[a-h][1-8][a-h][1-8][qrbn]?$/;

export class InvalidUciMoveError extends Error {
  constructor(readonly text: string) {
    super(`"${text}" no es una jugada UCI válida`);
    this.name = 'InvalidUciMoveError';
  }
}

export function isUciMove(text: string): text is UciMove {
  return UCI_MOVE_PATTERN.test(text);
}

export function toUciMove(text: string): UciMove {
  if (!isUciMove(text)) {
    throw new InvalidUciMoveError(text);
  }
  return text;
}

export function originSquare(move: UciMove): string {
  return move.slice(0, 2);
}

export function destinationSquare(move: UciMove): string {
  return move.slice(2, 4);
}

/** Letra de la pieza de promoción (q, r, b, n) o cadena vacía. */
export function promotionLetter(move: UciMove): string {
  return move.slice(4);
}
