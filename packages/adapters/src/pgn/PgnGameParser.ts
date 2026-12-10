import { createStableId, toUciMove, type GameRecord } from '@chess-trainer/core';
import { Chess } from 'chess.js';
import { isStandardVariant, readHeaders, type PgnHeaders } from './PgnHeaders';

export class UnsupportedVariantError extends Error {
  constructor(readonly variant: string) {
    super(`Variante no soportada: ${variant}`);
    this.name = 'UnsupportedVariantError';
  }
}

/** Convierte el texto PGN de una partida en un GameRecord del dominio. */
export class PgnGameParser {
  parse(pgn: string): GameRecord {
    // La variante se comprueba antes de cargar las jugadas: chess.js no entiende Chess960.
    ensureStandardVariant(readHeaders(pgn));
    const chess = new Chess();
    chess.loadPgn(pgn);
    const headers = chess.getHeaders();
    const history = chess.history({ verbose: true });
    const moves = history.map((move) => toUciMove(`${move.from}${move.to}${move.promotion ?? ''}`));
    const initialFen = history[0]?.before ?? chess.fen();
    const url = gameUrlFrom(headers);
    return {
      id: url ?? createStableId(`${initialFen}|${moves.join(' ')}`),
      url,
      initialFen,
      moves,
      headers,
    };
  }
}

function ensureStandardVariant(headers: PgnHeaders): void {
  if (!isStandardVariant(headers)) throw new UnsupportedVariantError(headers.Variant ?? '');
}

/** Chess.com usa el encabezado Link; Lichess pone la URL en Site. */
function gameUrlFrom(headers: Readonly<Record<string, string>>): string | undefined {
  const site = headers.Site;
  return headers.Link ?? (site?.startsWith('http') ? site : undefined);
}
