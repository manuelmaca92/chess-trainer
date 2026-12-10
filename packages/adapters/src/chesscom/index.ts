// Adaptador de la API pública de Chess.com (usa fetch: funciona en el navegador y en Node 18+).
export { ChessComGameArchive, ChessComUnavailableError, DEFAULT_CHESS_COM_OPTIONS, type ChessComArchiveOptions } from './ChessComGameArchive';
export { ChessComGameMapper } from './ChessComGameMapper';
export { clocksOf, endingOf, openingOf, resultOf, timeControlOf } from './ChessComLabels';
