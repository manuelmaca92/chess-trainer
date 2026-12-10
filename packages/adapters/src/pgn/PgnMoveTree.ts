import { toUciMove, type Fen, type UciMove } from '@chess-trainer/core';
import { Chess } from 'chess.js';

export type MovetextToken =
  | { readonly kind: 'move'; readonly san: string }
  | { readonly kind: 'open' }
  | { readonly kind: 'close' };

/** Comentarios, NAG ($1), números de jugada, resultados, paréntesis de variantes y jugadas. */
const TOKEN_PATTERN = /\{[^}]*\}|;[^\n]*|\(|\)|\$\d+|\d+\.(?:\.\.)?|\*|1-0|0-1|1\/2-1\/2|[^\s(){};]+/g;
const IGNORED_TOKEN = /^(?:\{|;|\$|\d+\.|\*$|1-0$|0-1$|1\/2-1\/2$)/;
const OPEN: MovetextToken = { kind: 'open' };
const CLOSE: MovetextToken = { kind: 'close' };

export class RepertoireFormatError extends Error {
  constructor(message: string, options?: { cause?: unknown }) {
    super(message, options);
    this.name = 'RepertoireFormatError';
  }
}

export function tokenizeMovetext(movetext: string): MovetextToken[] {
  return [...movetext.matchAll(TOKEN_PATTERN)]
    .map((match) => match[0])
    .filter((text) => !IGNORED_TOKEN.test(text))
    .map(toToken);
}

function toToken(text: string): MovetextToken {
  if (text === '(') return OPEN;
  if (text === ')') return CLOSE;
  return { kind: 'move', san: normalizeSan(text) };
}

/** Quita las valoraciones (!?, ?!) y acepta el enroque escrito con ceros, habitual al copiar a mano. */
function normalizeSan(text: string): string {
  return text.replace(/[!?]+$/, '').replace(/^0-0-0/, 'O-O-O').replace(/^0-0/, 'O-O');
}

interface MoveNode {
  readonly fen: Fen;
  readonly move?: UciMove;
  readonly parent?: MoveNode;
  readonly children: MoveNode[];
}

/**
 * Árbol de jugadas de un PGN con variantes. Una variante "( ... )" es una alternativa a la última
 * jugada, así que empieza desde la posición anterior a ella. Las partidas que comparten jugadas
 * (capítulos de un estudio) se funden en el mismo árbol.
 */
export class PgnMoveTree {
  readonly root: MoveNode;

  constructor(startFen: Fen) {
    this.root = { fen: startFen, children: [] };
  }

  addGame(tokens: readonly MovetextToken[]): void {
    const stack: MoveNode[] = [];
    let current = this.root;
    for (const token of tokens) current = this.apply(token, current, stack);
  }

  /** Cada camino de la raíz a una hoja es una línea del repertorio. */
  lines(): UciMove[][] {
    const lines: UciMove[][] = [];
    const visit = (node: MoveNode, path: readonly UciMove[]): void => {
      const here = node.move === undefined ? [...path] : [...path, node.move];
      if (node.children.length === 0 && here.length > 0) lines.push(here);
      for (const child of node.children) visit(child, here);
    };
    visit(this.root, []);
    return lines;
  }

  private apply(token: MovetextToken, current: MoveNode, stack: MoveNode[]): MoveNode {
    switch (token.kind) {
      case 'open':
        stack.push(current);
        return current.parent ?? fail('Hay una variante antes de la primera jugada.');
      case 'close':
        return stack.pop() ?? fail('Sobra un paréntesis de cierre ")".');
      case 'move':
        return this.play(current, token.san);
    }
  }

  private play(node: MoveNode, san: string): MoveNode {
    const { move, fen } = resolve(node.fen, san);
    const existing = node.children.find((child) => child.move === move);
    if (existing !== undefined) return existing;
    const child: MoveNode = { fen, move, parent: node, children: [] };
    node.children.push(child);
    return child;
  }
}

function resolve(fen: Fen, san: string): { readonly move: UciMove; readonly fen: Fen } {
  try {
    const played = new Chess(fen).move(san);
    return { move: toUciMove(played.lan), fen: played.after };
  } catch (error) {
    throw new RepertoireFormatError(`La jugada "${san}" no es legal en esa posición o no se entiende.`, { cause: error });
  }
}

function fail(message: string): never {
  throw new RepertoireFormatError(message);
}
