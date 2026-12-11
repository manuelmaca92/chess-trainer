// Adaptadores que solo funcionan en Node (procesos hijo y sistema de archivos).
export { ChildProcessUciTransport } from './ChildProcessUciTransport';
export { readLocalFile } from './LocalFileFetcher';
export { PgnFileGameSource, type InvalidGameListener } from './PgnFileGameSource';
export { PuzzleFileSink } from './PuzzleFileSink';
export { readTextLines } from './TextFileLines';
