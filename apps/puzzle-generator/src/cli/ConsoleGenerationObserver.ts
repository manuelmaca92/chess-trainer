import type { GameRecord, GenerationObserver, MistakeCandidate, Puzzle } from '@chess-trainer/core';
import { describeRejection } from './reports';

export type WriteLine = (line: string) => void;

/** Presentación del avance en la terminal. Recibe dónde escribir, así se puede probar sin consola. */
export class ConsoleGenerationObserver implements GenerationObserver {
  constructor(
    private readonly writeLine: WriteLine,
    private readonly verbose = false,
  ) {}

  gameScanned(game: GameRecord, gameNumber: number, candidates: number): void {
    this.writeLine(`Partida ${gameNumber}: ${candidates} candidato(s) · ${gameLabel(game)}`);
  }

  gameFailed(game: GameRecord, error: Error): void {
    this.writeLine(`  ✗ Partida omitida (${gameLabel(game)}): ${error.message}`);
  }

  candidateRejected(candidate: MistakeCandidate, reason: string): void {
    if (this.verbose) {
      this.writeLine(`  · Jugada ${moveLabel(candidate.ply)} descartada: ${describeRejection(reason)}`);
    }
  }

  puzzleCreated(puzzle: Puzzle): void {
    this.writeLine(`  ✓ Puzzle ${puzzle.id} · rating ${puzzle.rating} · ${puzzle.themes.join(', ')}`);
  }
}

/** Notación de ajedrez a partir del ply: 0 → "1.", 1 → "1...", 2 → "2.". */
export function moveLabel(ply: number): string {
  const moveNumber = Math.floor(ply / 2) + 1;
  return ply % 2 === 0 ? `${moveNumber}.` : `${moveNumber}...`;
}

function gameLabel(game: GameRecord): string {
  const white = game.headers.White ?? '?';
  const black = game.headers.Black ?? '?';
  return `${white} - ${black}`;
}
