import type { Color } from '../chess/Color';
import type { UciMove } from '../chess/UciMove';

/** Una apertura con nombre del catálogo: código ECO, nombre y jugadas desde la posición inicial. */
export interface NamedOpening {
  readonly eco: string;
  /** "Familia: Variante, Subvariante…", como en el catálogo de Lichess. */
  readonly name: string;
  readonly moves: readonly UciMove[];
}

/** Una apertura con todas sus subvariantes del catálogo: lo que se aprende como un repertorio. */
export interface OpeningGroup {
  readonly name: string;
  readonly family: string;
  /** La línea que define la apertura: la más corta con ese nombre exacto o, si no hay, la más corta del grupo. */
  readonly main: NamedOpening;
  /** La línea principal y todas sus subvariantes, en el orden del catálogo. */
  readonly openings: readonly NamedOpening[];
  /** El bando que elige la apertura (ver `choosingColorOf`). */
  readonly color: Color;
}

/** "King's Gambit Accepted" → "King's Gambit": aceptar o rehusar un gambito sigue siendo ese gambito. */
const ANSWERED_GAMBIT = /^(.+) (Accepted|Declined)$/;

/**
 * "Familia: Variante, Sub" → "Familia: Variante"; "Familia: Variante" → "Familia"; "X Accepted" → "X".
 * Las demás familias no tienen padre.
 */
export function parentNameOf(name: string): string | undefined {
  const comma = name.lastIndexOf(',');
  if (comma >= 0) return name.slice(0, comma).trim();
  const colon = name.indexOf(':');
  if (colon >= 0) return name.slice(0, colon).trim();
  return ANSWERED_GAMBIT.exec(name)?.[1];
}

/** Una familia es un nombre sin variante; los gambitos aceptados o rehusados son familias y también variantes. */
const isFamilyName = (name: string): boolean => !/[:,]/.test(name);

/** El nombre y sus antecesores, del más concreto a la familia. */
function lineageOf(name: string): string[] {
  const lineage = [name];
  for (let parent = parentNameOf(name); parent !== undefined; parent = parentNameOf(parent)) lineage.push(parent);
  return lineage;
}

const lastMoverOf = (moves: readonly UciMove[]): Color => (moves.length % 2 === 1 ? 'white' : 'black');

/** La parte más concreta del nombre: "Sicilian Defense: Najdorf Variation, English Attack" → "English Attack". */
function ownPartOf(name: string): string {
  return name.split(/[:,]/).at(-1)?.trim() ?? name;
}

/** Un gambito, o aceptarlo o rehusarlo, lo decide quien hace esa jugada: la última de la línea. */
const DECIDED_BY_LAST_MOVE = /\b(Gambit|Accepted|Declined)\b/;
const CHOSEN_BY_BLACK = /\b(Defen[cs]e|Countergambit)\b/;
const CHOSEN_BY_WHITE = /\b(Opening|Game|Attack|System)\b/;

/**
 * Quién elige una apertura, según la costumbre de los nombres: una "Defense" la elige el negro y una
 * "Opening", "Game", "Attack" o "System", el blanco. Si el nombre no lo dice, la elige quien hace la última
 * jugada de su línea (el catálogo a veces añade una jugada más, como 3.Cc3 en la India de Rey).
 */
export function choosingColorOf(name: string, moves: readonly UciMove[]): Color {
  const own = ownPartOf(name);
  if (DECIDED_BY_LAST_MOVE.test(own)) return lastMoverOf(moves);
  if (CHOSEN_BY_BLACK.test(own)) return 'black';
  if (CHOSEN_BY_WHITE.test(own)) return 'white';
  return lastMoverOf(moves);
}

/**
 * Índice del catálogo de aperturas: agrupa cada nombre con sus subvariantes (aunque el catálogo no traiga
 * una línea con ese nombre exacto) y ordena las familias de la más estudiada (más variantes) a la menos.
 */
export class OpeningCatalog {
  private readonly members = new Map<string, NamedOpening[]>();
  private readonly children = new Map<string, Set<string>>();
  private readonly groups = new Map<string, OpeningGroup>();

  private constructor(readonly openings: readonly NamedOpening[]) {
    for (const opening of openings) this.index(opening);
    for (const [name, members] of this.members) this.groups.set(name, groupOf(name, members));
  }

  static of(openings: readonly NamedOpening[]): OpeningCatalog {
    return new OpeningCatalog(openings);
  }

  get(name: string): OpeningGroup | undefined {
    return this.groups.get(name);
  }

  /** Todas las aperturas con nombre, de familias a subvariantes. */
  all(): readonly OpeningGroup[] {
    return bySize([...this.groups.values()]);
  }

  families(): readonly OpeningGroup[] {
    return bySize([...this.groups.values()].filter((group) => isFamilyName(group.name)));
  }

  variationsOf(name: string): readonly OpeningGroup[] {
    const names = [...(this.children.get(name) ?? [])];
    return bySize(names.map((child) => this.groups.get(child)).filter((group) => group !== undefined));
  }

  /**
   * Las líneas para armar el repertorio de una apertura. Primero las de nombre más general y más cortas:
   * si dos líneas piden jugadas distintas tuyas en la misma posición, el repertorio se queda con la primera.
   */
  linesOf(name: string): readonly (readonly UciMove[])[] {
    const members = this.members.get(name) ?? [];
    const rank = (opening: NamedOpening): number => lineageOf(opening.name).length * 1000 + opening.moves.length;
    return [...members].sort((first, second) => rank(first) - rank(second)).map((opening) => opening.moves);
  }

  private index(opening: NamedOpening): void {
    const lineage = lineageOf(opening.name);
    lineage.forEach((name, position) => {
      const members = this.members.get(name) ?? [];
      members.push(opening);
      this.members.set(name, members);
      const parent = lineage[position + 1];
      if (parent !== undefined) this.children.set(parent, (this.children.get(parent) ?? new Set()).add(name));
    });
  }
}

function groupOf(name: string, members: readonly NamedOpening[]): OpeningGroup {
  const exact = members.filter((opening) => opening.name === name);
  const main = shortestOf(exact.length > 0 ? exact : members);
  const family = lineageOf(name).find(isFamilyName) ?? name;
  return { name, family, main, openings: members, color: choosingColorOf(name, main.moves) };
}

function shortestOf(openings: readonly NamedOpening[]): NamedOpening {
  return openings.reduce((shortest, candidate) => (candidate.moves.length < shortest.moves.length ? candidate : shortest));
}

function bySize(groups: OpeningGroup[]): OpeningGroup[] {
  return groups.sort((first, second) => second.openings.length - first.openings.length || first.name.localeCompare(second.name));
}
