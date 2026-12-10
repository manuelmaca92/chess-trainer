import { AnalysisLimit, DEFAULT_GENERATOR_SETTINGS, DEFAULT_SAMPLE_SETTINGS } from '@chess-trainer/core';
import { isAbsolute } from 'node:path';
import { describe, expect, it } from 'vitest';
import { UsageError } from '../src/cli/arguments';
import { parseBenchOptions } from '../src/cli/benchOptions';
import { moveLabel } from '../src/cli/ConsoleGenerationObserver';
import { parseGenerateOptions } from '../src/cli/generateOptions';
import { parseLichessOptions } from '../src/cli/lichessOptions';
import { parseOpeningsOptions } from '../src/cli/openingsOptions';
import { describeRejection } from '../src/cli/reports';

describe('opciones de generate', () => {
  it('acepta archivos como argumentos y aplica los valores por defecto', () => {
    const options = parseGenerateOptions(['partidas.pgn']);

    if (options === 'help') throw new Error('no debía pedir ayuda');
    expect(options.pgnPaths).toHaveLength(1);
    expect(isAbsolute(options.pgnPaths[0]!)).toBe(true);
    expect(options.outputPath.replaceAll('\\', '/')).toMatch(/output\/puzzles\.json$/);
    expect(options.engine.choice).toEqual({ kind: 'bundled', flavor: 'full' });
    expect(options.limits.maxPuzzlesPerGame).toBe(2);
    expect(options.settings).toEqual(DEFAULT_GENERATOR_SETTINGS);
  });

  it('traduce las opciones a la configuración del generador', () => {
    const options = parseGenerateOptions([
      '--pgn', 'a.pgn', '--max-games', '10', '--solve-nodes', '2_000_000', '--engine', 'C:/sf/stockfish.exe', '--threads', '6',
    ]);

    if (options === 'help') throw new Error('no debía pedir ayuda');
    expect(options.limits.maxGames).toBe(10);
    expect(options.settings.solve.limit).toEqual(AnalysisLimit.nodes(2_000_000));
    expect(options.settings.scan).toEqual(DEFAULT_GENERATOR_SETTINGS.scan);
    expect(options.engine).toMatchObject({ choice: { kind: 'native' }, threads: 6 });
  });

  it('las variantes de un solo hilo ignoran --threads', () => {
    const options = parseBenchOptions(['--flavor', 'lite-single', '--threads', '8']);

    expect(options !== 'help' && options.engine.threads).toBe(1);
  });

  it('explica los errores de uso', () => {
    expect(() => parseGenerateOptions([])).toThrow(UsageError);
    expect(() => parseGenerateOptions(['a.pgn', '--per-game', 'cero'])).toThrow('--per-game debe ser un entero positivo');
    expect(() => parseGenerateOptions(['a.pgn', '--flavor', 'turbo'])).toThrow('--flavor debe ser uno de');
    expect(() => parseGenerateOptions(['a.pgn', '--desconocida'])).toThrow(UsageError);
  });

  it('reconoce la petición de ayuda', () => {
    expect(parseGenerateOptions(['--help'])).toBe('help');
    expect(parseBenchOptions(['-h'])).toBe('help');
  });
});

describe('presentación', () => {
  it('muestra las jugadas en notación de ajedrez', () => {
    expect(moveLabel(0)).toBe('1.');
    expect(moveLabel(1)).toBe('1...');
    expect(moveLabel(117)).toBe('59...');
  });

  it('traduce los motivos de descarte y deja pasar los desconocidos', () => {
    expect(describeRejection('ambiguous-mate')).toBe('había más de un camino al mate');
    expect(describeRejection('otra-regla')).toBe('otra-regla');
  });
});

describe('opciones de lichess', () => {
  it('toma el archivo de Lichess y aplica la muestra por defecto', () => {
    const options = parseLichessOptions(['lichess_db_puzzle.csv.zst']);

    if (options === 'help') throw new Error('no debía pedir ayuda');
    expect(isAbsolute(options.inputPath)).toBe(true);
    expect(options.outputPath.replaceAll('\\', '/')).toMatch(/output\/lichess-puzzles\.json$/);
    expect(options.settings).toEqual(DEFAULT_SAMPLE_SETTINGS);
  });

  it('ajusta el tamaño de la muestra y los filtros de calidad', () => {
    const options = parseLichessOptions(['db.csv', '--per-bucket', '50', '--min-plays', '2_000', '--min-popularity', '90']);

    expect(options !== 'help' && options.settings).toMatchObject({ perBucket: 50, minPlays: 2000, minPopularity: 90 });
  });

  it('exige el archivo de entrada', () => {
    expect(() => parseLichessOptions(['--per-bucket', '50'])).toThrow(UsageError);
  });
});

describe('opciones de openings', () => {
  it('acepta una carpeta o varios archivos y escribe por defecto en output/', () => {
    const options = parseOpeningsOptions(['chess-openings', 'extra.tsv']);

    expect(options).not.toBe('help');
    if (options === 'help') return;
    expect(options.inputPaths).toHaveLength(2);
    expect(options.inputPaths.every((path) => isAbsolute(path))).toBe(true);
    expect(options.outputPath.replaceAll('\\', '/')).toMatch(/output\/openings\.json$/);
  });

  it('pide la entrada y muestra la ayuda', () => {
    expect(() => parseOpeningsOptions([])).toThrow(UsageError);
    expect(parseOpeningsOptions(['--help'])).toBe('help');
  });
});
