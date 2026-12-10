import type { Puzzle, PuzzleSink } from '@chess-trainer/core';
import { once } from 'node:events';
import { createWriteStream, type WriteStream } from 'node:fs';
import { mkdir } from 'node:fs/promises';
import { dirname, extname } from 'node:path';

/** Estrategia de serialización: cómo se ve el archivo al principio, entre puzzles y al final. */
interface PuzzleFileFormat {
  readonly header: string;
  item(json: string, index: number): string;
  readonly footer: string;
}

/** Un arreglo JSON: lo que cargará la PWA. */
const JSON_ARRAY_FORMAT: PuzzleFileFormat = {
  header: '[\n',
  item: (json, index) => `${index > 0 ? ',\n' : ''}  ${json}`,
  footer: '\n]\n',
};

/** Una línea por puzzle: robusto ante cortes, útil para lotes muy largos. */
const JSON_LINES_FORMAT: PuzzleFileFormat = {
  header: '',
  item: (json) => `${json}\n`,
  footer: '',
};

/** Guarda los puzzles a medida que se generan. El formato se elige por extensión (.json o .jsonl). */
export class PuzzleFileSink implements PuzzleSink {
  private written = 0;
  private failure: Error | undefined;

  private constructor(
    private readonly stream: WriteStream,
    private readonly format: PuzzleFileFormat,
  ) {
    stream.on('error', (error) => {
      this.failure = error;
    });
  }

  static async open(filePath: string): Promise<PuzzleFileSink> {
    await mkdir(dirname(filePath), { recursive: true });
    const format = extname(filePath).toLowerCase() === '.jsonl' ? JSON_LINES_FORMAT : JSON_ARRAY_FORMAT;
    const sink = new PuzzleFileSink(createWriteStream(filePath, { encoding: 'utf8' }), format);
    await sink.write(format.header);
    return sink;
  }

  async save(puzzle: Puzzle): Promise<void> {
    await this.write(this.format.item(JSON.stringify(puzzle), this.written));
    this.written++;
  }

  async close(): Promise<void> {
    await this.write(this.format.footer);
    this.stream.end();
    await once(this.stream, 'finish');
  }

  private async write(chunk: string): Promise<void> {
    if (this.failure) {
      throw this.failure;
    }
    if (chunk !== '' && !this.stream.write(chunk)) {
      await once(this.stream, 'drain');
    }
  }
}
