// Adaptadores portables: funcionan igual en Node y en el navegador.
export { ChessJsPosition, ChessJsPositionFactory } from './chessjs/ChessJsPosition';
export { PgnGameParser, UnsupportedVariantError } from './pgn/PgnGameParser';
export { PgnGameSplitter } from './pgn/PgnGameSplitter';
export { TransportEvents } from './uci/TransportEvents';
export { UciChannel, UciEngineError, type UciRequest } from './uci/UciChannel';
export { UciEngine, toGoCommand, type UciEngineOptions } from './uci/UciEngine';
export { parseUciInfo, type UciInfo } from './uci/UciInfoParser';
export { UciSearchCollector } from './uci/UciSearchCollector';
export type { CloseListener, LineListener, UciTransport, Unsubscribe } from './uci/UciTransport';
export { FetchPuzzleCatalog, type Fetcher } from './catalog/FetchPuzzleCatalog';
export { PuzzleFormatError, parsePuzzleCollection, type ParsedPuzzles } from './catalog/PuzzleJsonParser';
export { FetchRepertoireLibrary, LibraryFormatError } from './catalog/FetchRepertoireLibrary';
export { FetchOpeningCatalog } from './catalog/FetchOpeningCatalog';
export { OpeningCatalogFormatError, parseOpenings, serializeOpenings } from './catalog/OpeningCatalogJson';
export { FetchOpeningAnalysis } from './catalog/FetchOpeningAnalysis';
export {
  OpeningAnalysisFormatError,
  decodeAnalyzedPosition,
  encodeAnalyzedPosition,
  parseOpeningAnalysis,
  serializeOpeningAnalysis,
  type OpeningAnalysisFile,
} from './catalog/OpeningAnalysisJson';
export { PgnRepertoireParser } from './pgn/PgnRepertoireParser';
export { PgnMoveTree, RepertoireFormatError, tokenizeMovetext, type MovetextToken } from './pgn/PgnMoveTree';
export * from './chesscom/index';
export * from './lichess/index';
