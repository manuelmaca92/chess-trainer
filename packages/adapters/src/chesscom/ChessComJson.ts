/**
 * Forma de los datos de la API pública de Chess.com que usa la app. Es una frontera externa:
 * se valida lo necesario y lo que no encaja se descarta en lugar de romper la importación.
 */
export interface ChessComPlayer {
  readonly username: string;
  readonly rating: number;
  /** "win", "checkmated", "resigned", "timeout", "agreed", "repetition"... */
  readonly result: string;
}

export interface ChessComGame {
  readonly url: string;
  readonly pgn: string;
  /** Segundos desde 1970. */
  readonly end_time: number;
  readonly rated?: boolean;
  readonly rules: string;
  readonly time_class: string;
  /** "300", "180+2" o, en las de correspondencia, "1/86400". */
  readonly time_control: string;
  readonly white: ChessComPlayer;
  readonly black: ChessComPlayer;
  /** URL de la apertura, por ejemplo https://www.chess.com/openings/Caro-Kann-Defense-Advance-Variation */
  readonly eco?: string;
}

type JsonObject = Readonly<Record<string, unknown>>;

function isObject(value: unknown): value is JsonObject {
  return typeof value === 'object' && value !== null;
}

function isPlayer(value: unknown): value is ChessComPlayer {
  return isObject(value) && typeof value.username === 'string' && typeof value.rating === 'number' && typeof value.result === 'string';
}

function isGame(value: unknown): value is ChessComGame {
  return (
    isObject(value) &&
    ['url', 'pgn', 'rules', 'time_class', 'time_control'].every((field) => typeof value[field] === 'string') &&
    typeof value.end_time === 'number' &&
    isPlayer(value.white) &&
    isPlayer(value.black)
  );
}

/** Las URL de los archivos mensuales, de la más antigua a la más reciente. */
export function readArchiveList(json: unknown): readonly string[] {
  const archives = isObject(json) ? json.archives : undefined;
  return Array.isArray(archives) ? archives.filter((entry): entry is string => typeof entry === 'string') : [];
}

/** Las partidas de un mes que tienen la forma esperada, de la más reciente a la más antigua. */
export function readMonthGames(json: unknown): readonly ChessComGame[] {
  const games = isObject(json) ? json.games : undefined;
  if (!Array.isArray(games)) return [];
  return games.filter(isGame).sort((first, second) => second.end_time - first.end_time);
}
