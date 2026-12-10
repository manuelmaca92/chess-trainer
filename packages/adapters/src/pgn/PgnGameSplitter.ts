const HEADER_LINE = /^\s*\[\w+\s+".*"\]\s*$/;

/**
 * Separa un archivo con muchas partidas PGN en el texto de cada una.
 * Trabaja línea a línea para no cargar archivos enormes en memoria.
 */
export class PgnGameSplitter {
  private lines: string[] = [];
  private hasMovetext = false;

  /** Recibe una línea; si con ella empieza una partida nueva, devuelve el texto de la anterior. */
  push(line: string): string | undefined {
    const isHeader = HEADER_LINE.test(line);
    const completed = isHeader && this.hasMovetext ? this.flush() : undefined;
    if (!isHeader && line.trim() !== '') {
      this.hasMovetext = true;
    }
    this.lines.push(line);
    return completed;
  }

  /** Devuelve la última partida pendiente, si la hay. */
  finish(): string | undefined {
    const text = this.flush();
    return text === '' ? undefined : text;
  }

  private flush(): string {
    const text = this.lines.join('\n').trim();
    this.lines = [];
    this.hasMovetext = false;
    return text;
  }
}
