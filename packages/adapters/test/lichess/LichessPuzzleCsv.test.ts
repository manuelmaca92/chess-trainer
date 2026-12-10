import { describe, expect, it } from 'vitest';
import { LichessFormatError, LichessPuzzleCsv } from '../../src/index';

const HEADER = 'PuzzleId,FEN,Moves,Rating,RatingDeviation,Popularity,NbPlays,Themes,GameUrl,OpeningTags,DailyDate';
/** Filas reales de la base de Lichess. */
const BLACK_TO_MOVE =
  '00008,r6k/pp2r2p/4Rp1Q/3p4/8/1N1P2R1/PqP2bPP/7K b - - 0 24,f2g3 e6e7 b2b1 b3c1 b1c1 h6c1,1866,76,95,10675,crushing hangingPiece long middlegame,https://lichess.org/game/787zsVup/black#48,,';
const WHITE_TO_MOVE =
  '0000D,5rk1/1p3ppp/pq3b2/8/8/1P1Q1N2/P4PPP/3R2K1 w - - 2 27,d3d6 f8d8 d6d8 f6d8,1460,75,96,37953,advantage endgame short master,https://lichess.org/F8M8OS71#53,,';

describe('LichessPuzzleCsv', () => {
  const csv = LichessPuzzleCsv.fromHeader(HEADER);

  it('convierte una fila en un puzzle con lo que dicen de él los jugadores', () => {
    expect(csv.parse(BLACK_TO_MOVE)).toEqual({
      puzzle: {
        id: 'lichess-00008',
        fen: 'r6k/pp2r2p/4Rp1Q/3p4/8/1N1P2R1/PqP2bPP/7K b - - 0 24',
        moves: ['f2g3', 'e6e7', 'b2b1', 'b3c1', 'b1c1', 'h6c1'],
        rating: 1866,
        themes: ['crushing', 'hangingPiece', 'long', 'middlegame'],
        source: { gameId: '787zsVup', gameUrl: 'https://lichess.org/game/787zsVup/black#48', ply: 47 },
      },
      popularity: 95,
      plays: 10675,
      ratingDeviation: 76,
    });
  });

  it('omite los temas que la app no conoce y acepta enlaces de partida sin /game/', () => {
    const parsed = csv.parse(WHITE_TO_MOVE);

    expect(parsed?.puzzle.themes).toEqual(['advantage', 'endgame', 'short']);
    expect(parsed?.puzzle.source).toMatchObject({ gameId: 'F8M8OS71', ply: 52 });
  });

  it('busca las columnas por nombre, así que su orden puede cambiar', () => {
    const reordered = LichessPuzzleCsv.fromHeader('Rating,PuzzleId,FEN,Moves,RatingDeviation,Popularity,NbPlays,Themes,GameUrl');
    const row = '1460,0000D,5rk1/1p3ppp/pq3b2/8/8/1P1Q1N2/P4PPP/3R2K1 w - - 2 27,d3d6 f8d8,75,96,37953,short,https://lichess.org/F8M8OS71#53';

    expect(reordered.parse(row)?.puzzle).toMatchObject({ id: 'lichess-0000D', rating: 1460, moves: ['d3d6', 'f8d8'] });
  });

  it('descarta las filas que no tienen la forma de un puzzle', () => {
    const variants = [
      BLACK_TO_MOVE.replace('f2g3 e6e7 b2b1 b3c1 b1c1 h6c1', 'f2g3 e6e7 b2b1'),
      BLACK_TO_MOVE.replace('f2g3', 'Rxg3'),
      BLACK_TO_MOVE.replace(',1866,', ',mil,'),
      BLACK_TO_MOVE.replace(',10675,', ',,'),
      '',
    ];

    expect(variants.map((row) => csv.parse(row))).toEqual([undefined, undefined, undefined, undefined, undefined]);
  });

  it('avisa si al archivo le faltan columnas', () => {
    expect(() => LichessPuzzleCsv.fromHeader('PuzzleId,FEN,Moves,Rating')).toThrow(LichessFormatError);
  });
});
