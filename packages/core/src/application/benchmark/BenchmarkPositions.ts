import type { Fen } from '../../domain/chess/Fen';

export interface BenchmarkPosition {
  readonly name: string;
  readonly fen: Fen;
}

/** Posiciones variadas: el rendimiento del motor cambia mucho entre apertura, medio juego y final. */
export const BENCHMARK_POSITIONS: readonly BenchmarkPosition[] = [
  {
    name: 'Apertura (italiana)',
    fen: 'r1bqkbnr/pppp1ppp/2n5/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R b KQkq - 3 3',
  },
  {
    name: 'Medio juego posicional',
    fen: 'r1bq1rk1/pp2bppp/2n1pn2/2pp4/2PP4/2N1PN2/PP2BPPP/R1BQ1RK1 w - - 0 8',
  },
  {
    name: 'Medio juego táctico (siciliana)',
    fen: 'r2q1rk1/3nbppp/p2pbn2/1p2p3/4P1P1/1NN1BP2/PPPQ3P/2KR1B1R w - - 0 12',
  },
  {
    name: 'Final de torres',
    fen: '8/5pk1/6p1/8/3R4/6P1/r4PK1/8 w - - 0 40',
  },
];
