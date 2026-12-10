import type { GameRecord, GameSource } from '@chess-trainer/core';
import { createReadStream } from 'node:fs';
import { createInterface } from 'node:readline';
import type { PgnGameParser } from '../pgn/PgnGameParser';
import { PgnGameSplitter } from '../pgn/PgnGameSplitter';

export type InvalidGameListener = (error: Error, filePath: string) => void;

/** Fuente de partidas desde uno o varios archivos PGN, leídos en streaming. */
export class PgnFileGameSource implements GameSource {
  constructor(
    private readonly filePaths: readonly string[],
    private readonly parser: PgnGameParser,
    private readonly onInvalidGame: InvalidGameListener = () => undefined,
  ) {}

  async *games(): AsyncIterable<GameRecord> {
    for (const filePath of this.filePaths) {
      yield* this.gamesIn(filePath);
    }
  }

  private async *gamesIn(filePath: string): AsyncIterable<GameRecord> {
    const splitter = new PgnGameSplitter();
    const lines = createInterface({ input: createReadStream(filePath, { encoding: 'utf8' }), crlfDelay: Infinity });
    for await (const line of lines) {
      yield* this.parseOrReport(splitter.push(line), filePath);
    }
    yield* this.parseOrReport(splitter.finish(), filePath);
  }

  private *parseOrReport(pgn: string | undefined, filePath: string): Iterable<GameRecord> {
    if (pgn === undefined) {
      return;
    }
    let game: GameRecord | undefined;
    try {
      game = this.parser.parse(pgn);
    } catch (error) {
      this.onInvalidGame(error instanceof Error ? error : new Error(String(error)), filePath);
    }
    if (game) {
      yield game;
    }
  }
}
