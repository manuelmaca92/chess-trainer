import { describe, expect, it } from 'vitest';
import { AnalysisLimit, LiveEvaluation, toUciMove, type ChessEngine, type EngineLauncher, type LiveScore } from '../../src/index';
import { MoveSetBoard } from '../support/MoveSetBoard';
import { ScriptedEngine, cp, line as engineLine } from '../support/ScriptedEngine';

const board = new MoveSetBoard();
/** Tras 1.e4: le toca al negro, así que lo que diga el motor hay que darlo vuelta para las blancas. */
const AFTER_E4 = board.fromFen(MoveSetBoard.START).play(toUciMove('e2e4')).fen;
const AFTER_D4 = board.fromFen(MoveSetBoard.START).play(toUciMove('d2d4')).fen;

class CountingLauncher implements EngineLauncher {
  launches = 0;

  constructor(
    private readonly engine: ChessEngine,
    private failures = 0,
  ) {}

  launch(): Promise<ChessEngine> {
    this.launches++;
    if (this.failures > 0) {
      this.failures--;
      return Promise.reject(new Error('el motor no cargó'));
    }
    return Promise.resolve(this.engine);
  }
}

function setup(failures = 0) {
  const engine = new ScriptedEngine()
    .thinks(AFTER_E4, [engineLine('e7e5', cp(10), 5), engineLine('c7c5', cp(40), 10)])
    .respond(AFTER_E4, [engineLine('e7e5 g1f3', cp(25), 18)])
    .respond(AFTER_D4, [engineLine('d7d5', cp(-20), 18)]);
  const launcher = new CountingLauncher(engine, failures);
  const live = new LiveEvaluation(launcher, board, { limit: AnalysisLimit.capped(1000, 100) });
  return { engine, launcher, live };
}

/** Lo que recibe la barra, en orden. */
function listener() {
  const heard: (LiveScore | undefined)[] = [];
  return { heard, listen: (score: LiveScore | undefined) => heard.push(score) };
}

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

describe('LiveEvaluation', () => {
  it('avisa a cada profundidad y al terminar, siempre desde las blancas', async () => {
    const { engine, live } = setup();
    const { heard, listen } = listener();

    live.evaluate(AFTER_E4, listen);
    await settle();

    expect(heard).toEqual([
      { whiteScore: { cp: -10 }, depth: 5, final: false },
      { whiteScore: { cp: -40 }, depth: 10, final: false },
      { whiteScore: { cp: -25 }, depth: 18, final: true },
    ]);
    expect(engine.requests).toEqual([{ fen: AFTER_E4, limit: AnalysisLimit.capped(1000, 100), multiPv: 1 }]);
  });

  it('recuerda lo que ya evaluó: la misma posición no vuelve a pensarse', async () => {
    const { engine, launcher, live } = setup();
    live.evaluate(AFTER_E4, listener().listen);
    await settle();
    const { heard, listen } = listener();

    live.evaluate(AFTER_E4, listen);

    expect(heard).toEqual([{ whiteScore: { cp: -25 }, depth: 18, final: true }]);
    expect(engine.requests).toHaveLength(1);
    expect(launcher.launches).toBe(1);
  });

  it('solo piensa en la última posición: la anterior deja de avisar', async () => {
    const { live } = setup();
    const first = listener();
    const second = listener();

    live.evaluate(AFTER_E4, first.listen);
    live.evaluate(AFTER_D4, second.listen);
    await settle();

    expect(first.heard).toEqual([]);
    expect(second.heard).toEqual([{ whiteScore: { cp: 20 }, depth: 18, final: true }]);
  });

  it('al parar ya no avisa de nada', async () => {
    const { live } = setup();
    const { heard, listen } = listener();

    live.evaluate(AFTER_E4, listen);
    live.stop();
    await settle();

    expect(heard).toEqual([]);
  });

  it('si el motor no arranca lo dice, y en la siguiente posición lo vuelve a intentar', async () => {
    const { launcher, live } = setup(1);
    const failed = listener();
    const retried = listener();

    live.evaluate(AFTER_D4, failed.listen);
    await settle();
    live.evaluate(AFTER_D4, retried.listen);
    await settle();

    expect(failed.heard).toEqual([undefined]);
    expect(retried.heard).toEqual([{ whiteScore: { cp: 20 }, depth: 18, final: true }]);
    expect(launcher.launches).toBe(2);
  });
});
