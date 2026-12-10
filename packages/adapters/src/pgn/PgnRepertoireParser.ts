import { STANDARD_START_FEN, positionKey, type ParsedRepertoire, type RepertoireParser } from '@chess-trainer/core';
import { PgnGameSplitter } from './PgnGameSplitter';
import { isStandardVariant, movetextOf, readHeaders, type PgnHeaders } from './PgnHeaders';
import { PgnMoveTree, RepertoireFormatError, tokenizeMovetext } from './PgnMoveTree';

const UNKNOWN_VALUES = new Set(['', '?', '-']);

/**
 * Lee un repertorio en PGN: una partida con variantes, o varias (por ejemplo, los capítulos de un
 * estudio de Lichess). Todas las partidas que empiezan en la misma posición se funden en un árbol.
 */
export class PgnRepertoireParser implements RepertoireParser {
  parse(text: string): ParsedRepertoire {
    const assembler = new RepertoireAssembler();
    const games = splitGames(text);
    games.forEach((game, index) => {
      // Con una sola partida, decir "Capítulo 1" en los errores confundiría.
      assembler.add(game, games.length > 1 ? index + 1 : undefined);
    });
    return assembler.result();
  }
}

class RepertoireAssembler {
  private tree: PgnMoveTree | undefined;
  private suggestedName: string | undefined;
  private skippedChapters = 0;

  add(game: string, chapter: number | undefined): void {
    const headers = readHeaders(game);
    const tree = this.treeFor(headers);
    if (tree === undefined) {
      this.skippedChapters++;
      return;
    }
    this.suggestedName ??= nameFrom(headers);
    this.addMoves(tree, game, chapter);
  }

  /** El árbol al que se suma la partida; ninguno si es de otra variante o empieza en otra posición. */
  private treeFor(headers: PgnHeaders): PgnMoveTree | undefined {
    if (!isStandardVariant(headers)) return undefined;
    const startFen = completeFen(headers.FEN ?? STANDARD_START_FEN);
    this.tree ??= new PgnMoveTree(startFen);
    return positionKey(startFen) === positionKey(this.tree.root.fen) ? this.tree : undefined;
  }

  private addMoves(tree: PgnMoveTree, game: string, chapter: number | undefined): void {
    try {
      tree.addGame(tokenizeMovetext(movetextOf(game)));
    } catch (error) {
      if (chapter === undefined || !(error instanceof RepertoireFormatError)) throw error;
      throw new RepertoireFormatError(`Capítulo ${chapter}: ${error.message}`, { cause: error });
    }
  }

  result(): ParsedRepertoire {
    const lines = this.tree?.lines() ?? [];
    if (this.tree === undefined || lines.length === 0) {
      throw new RepertoireFormatError('El texto no tiene jugadas en formato PGN.');
    }
    return { suggestedName: this.suggestedName, startFen: this.tree.root.fen, lines, skippedChapters: this.skippedChapters };
  }
}

/** Algunos FEN copiados a mano no traen los contadores de jugadas; chess.js los exige. */
function completeFen(fen: string): string {
  const fields = fen.trim().split(/\s+/);
  return fields.length === 4 ? `${fields.join(' ')} 0 1` : fen.trim();
}

function splitGames(text: string): string[] {
  const splitter = new PgnGameSplitter();
  const games = text.split(/\r?\n/).map((line) => splitter.push(line));
  return [...games, splitter.finish()].filter((game) => game !== undefined);
}

/** Lichess pone el nombre del estudio en StudyName; otras fuentes, en Event u Opening. */
function nameFrom(headers: PgnHeaders): string | undefined {
  return [headers.StudyName, headers.Event, headers.Opening].find((value) => value !== undefined && !UNKNOWN_VALUES.has(value.trim()));
}
