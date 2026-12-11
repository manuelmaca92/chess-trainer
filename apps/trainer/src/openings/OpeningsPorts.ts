import type {
  Color,
  Fen,
  ImportResult,
  LibraryEntry,
  LiveScoreListener,
  MasteryLevel,
  MoveJudgement,
  RepertoireSummary,
  ScoreRecord,
  UciMove,
} from '@chess-trainer/core';

export interface ImportRequest {
  readonly pgn: string;
  readonly name: string;
  readonly color: Color;
}

export type LibraryMessage =
  | { readonly kind: 'working' }
  | { readonly kind: 'added'; readonly result: ImportResult }
  | { readonly kind: 'removed'; readonly name: string }
  | { readonly kind: 'error'; readonly message: string };

/** Passive View de la lista de repertorios: muestra y avisa; no decide nada. */
export interface RepertoireListView {
  onTrain(handler: (repertoireId: string) => void): void;
  onShowLines(handler: (repertoireId: string) => void): void;
  /** La vista pide confirmación antes de avisar: borrar no se puede deshacer. */
  onRemove(handler: (repertoireId: string) => void): void;
  onImport(handler: (request: ImportRequest) => void): void;
  open(): void;
  showRepertoires(repertoires: readonly RepertoireSummary[]): void;
  showMessage(message: LibraryMessage): void;
}

/** Una apertura del catálogo tal como se muestra en una lista. */
export interface OpeningItem {
  /** El nombre del catálogo, que la identifica. */
  readonly name: string;
  /** El nombre para mostrar, en español si se conoce la familia. */
  readonly label: string;
  readonly eco: string;
  /** Líneas del catálogo que reúne (la principal y sus subvariantes). */
  readonly lines: number;
  /** El bando que suele elegirla. */
  readonly color: Color;
}

export interface ExplorerList {
  readonly color: Color;
  readonly query: string;
  /** Repertorios listos (más completos, revisados con Stockfish) del color elegido; vacío al buscar. */
  readonly starters: readonly LibraryEntry[];
  readonly items: readonly OpeningItem[];
  /** Cuántas aperturas coinciden en total: al buscar, la lista muestra solo las primeras. */
  readonly total: number;
}

/** La ficha de una apertura: su posición, sus jugadas y sus variantes. */
export interface OpeningPreview {
  readonly item: OpeningItem;
  /** La posición al final de la línea principal y la última jugada, para el tablero. */
  readonly fen: Fen;
  readonly lastMove: UciMove;
  /** "1. e4 c5 2. Nf3 d6". */
  readonly moves: string;
  readonly variations: readonly OpeningItem[];
}

export type ExplorerMessage =
  | { readonly kind: 'loading' }
  | { readonly kind: 'working' }
  | { readonly kind: 'ready' }
  | { readonly kind: 'error'; readonly message: string };

/** Passive View del explorador de aperturas: la lista (por color o buscando) y la ficha de cada una. */
export interface OpeningExplorerView {
  onColorChange(handler: (color: Color) => void): void;
  onSearch(handler: (query: string) => void): void;
  onOpen(handler: (name: string) => void): void;
  onLearn(handler: (name: string, color: Color) => void): void;
  onLearnStarter(handler: (entryId: string) => void): void;
  onBack(handler: () => void): void;
  showList(list: ExplorerList): void;
  showPreview(preview: OpeningPreview): void;
  showMessage(message: ExplorerMessage): void;
}

/** Una evaluación de Stockfish para mostrar: siempre desde las blancas, como en una barra de evaluación. */
export interface ShownEvaluation {
  readonly whiteScore: ScoreRecord;
  /** Parte de la barra que llenan las blancas: de 0 (ganan las negras) a 1 (ganan las blancas). */
  readonly whiteShare: number;
}

/** La barra de evaluación junto al tablero; se gira con él: el bando que está abajo es `orientation`. */
export interface EvaluationBar {
  readonly evaluation: ShownEvaluation;
  readonly orientation: Color;
  /** El motor del celular sigue pensando: la cifra todavía puede cambiar. */
  readonly thinking: boolean;
}

/**
 * Puerto: el motor del dispositivo evalúa en vivo la posición que se ve cuando el análisis previo no la
 * cubre. Una sola a la vez: pedir otra, o parar, detiene la anterior y deja de avisar de ella.
 */
export interface LiveEvaluator {
  evaluate(fen: Fen, listener: LiveScoreListener): void;
  stop(): void;
}

/** Cómo queda la posición al final de una línea, para decirlo con palabras desde tu lado. */
export interface LineEvaluation {
  readonly whiteScore: ScoreRecord;
  readonly userColor: Color;
}

/** Las calificaciones que llevan marca: ?! (dudosa), ? (error) y ?? (error grave). */
export type FlawJudgement = Exclude<MoveJudgement, 'good'>;

/** Una jugada que Stockfish señala, como "3… f5", y qué tan mala es. */
export interface NotedMove {
  readonly move: string;
  readonly judgement: FlawJudgement;
}

/** Cómo te fue en un examen: tus jugadas que no tocaba repasar, preguntadas sin flecha. */
export interface ExamResult {
  readonly asked: number;
  /** Acertadas a la primera. */
  readonly correct: number;
  /** Las falladas, como "7… Bb4". */
  readonly failed: readonly string[];
}

/** Cómo terminó una línea: la pasada por ella, el repaso inmediato de memoria y el nivel en que queda. */
export interface LineResult {
  readonly learned: number;
  readonly remembered: number;
  readonly forgotten: number;
  /** Vueltas que hicieron falta para repetirla de memoria sin fallos, si tocó repetirla. */
  readonly recallRounds?: number;
  readonly exam?: ExamResult;
  readonly level: MasteryLevel;
  /** Lo que da Stockfish al final de la línea, si se conoce. */
  readonly evaluation?: LineEvaluation;
}

export type DrillStatus =
  | { readonly kind: 'loading' }
  /**
   * Jugada nueva: se muestra con una flecha y hay que jugarla. `punish` es la jugada del rival que acaba
   * de equivocarse (la tuya la castiga) y `flaw`, lo que Stockfish piensa de la tuya si es dudosa.
   */
  | { readonly kind: 'learn'; readonly move: string; readonly punish?: NotedMove; readonly flaw?: FlawJudgement }
  | { readonly kind: 'review' }
  | { readonly kind: 'correct' }
  | { readonly kind: 'wrong'; readonly move: string }
  /** Después de fallar: hay que jugar la correcta (marcada con flecha) para seguir. */
  | { readonly kind: 'retry'; readonly move: string }
  /** Viste jugadas con flecha: ahora toca repetir la línea entera de memoria. */
  | { readonly kind: 'recall-start' }
  | { readonly kind: 'recall' }
  /** El repaso de memoria tuvo fallos: vuelve a empezar desde el principio. */
  | { readonly kind: 'recall-again'; readonly mistakes: number }
  | { readonly kind: 'line-done'; readonly result: LineResult }
  | { readonly kind: 'idle'; readonly nextDueAt?: string; readonly newLimitReached: boolean }
  | { readonly kind: 'error'; readonly message: string };

/** La práctica normal (lo que toque del repertorio) o el examen de una línea que elegiste. */
export type DrillSessionKind = 'practice' | 'exam';

/** Passive View de la práctica de una línea. */
export interface LineDrillView {
  onBack(handler: () => void): void;
  /** Al terminar una línea: en la práctica, la siguiente; en un examen, volver a las líneas. */
  onNextLine(handler: () => void): void;
  onLearnMore(handler: () => void): void;
  open(session: DrillSessionKind): void;
  showSummary(summary: RepertoireSummary): void;
  showMoves(moves: string): void;
  /** La barra de evaluación; undefined la oculta (mientras te pregunta de memoria no se dan pistas). */
  showEvaluation(bar: EvaluationBar | undefined): void;
  showStatus(status: DrillStatus): void;
}

/** Una línea de un repertorio tal como se muestra en su lista. */
export interface LineItem {
  readonly index: number;
  /** "1. d4 d5 2. Bf4 Nf6 3. e3". */
  readonly moves: string;
  readonly level: MasteryLevel;
  readonly userMoves: number;
  readonly due: number;
  /** Tu jugada más fallada de la línea, como "2. Bf4", y cuántas veces la fallaste. */
  readonly weakest?: { readonly move: string; readonly lapses: number };
  /** Lo que da Stockfish al final de la línea, si se conoce. */
  readonly evaluation?: LineEvaluation;
}

export interface LinesOverview {
  readonly summary: RepertoireSummary;
  readonly lines: readonly LineItem[];
}

export type LinesMessage = { readonly kind: 'loading' } | { readonly kind: 'error'; readonly message: string };

/** Passive View de las líneas de un repertorio con su nivel. */
export interface RepertoireLinesView {
  onBack(handler: () => void): void;
  /** Examinarse de una línea (o aprenderla, si aún es nueva). */
  onExam(handler: (lineIndex: number) => void): void;
  open(): void;
  showLines(overview: LinesOverview): void;
  showMessage(message: LinesMessage): void;
}
