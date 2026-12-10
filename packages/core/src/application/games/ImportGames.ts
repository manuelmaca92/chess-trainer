import type { GameArchive } from '../ports/GamesPorts';
import type { GamesContext } from './GamesContext';

/** Los usuarios de Chess.com: de 3 a 25 letras, números, "_" o "-". */
const USERNAME = /^[A-Za-z0-9_-]{3,25}$/;

export class InvalidUsernameError extends Error {
  constructor(readonly username: string) {
    super(`"${username}" no parece un nombre de usuario: usa solo letras, números, "_" o "-".`);
    this.name = 'InvalidUsernameError';
  }
}

export interface ImportSummary {
  readonly added: number;
  readonly total: number;
}

/**
 * Caso de uso: trae tus partidas recientes. La primera vez trae hasta `maxGames`; después, solo las
 * nuevas. Si cambias de cuenta, se borra lo de la anterior, pero solo cuando la nueva existe.
 */
export class ImportGames {
  constructor(
    private readonly context: GamesContext,
    private readonly archive: GameArchive,
  ) {}

  async execute(rawUsername: string): Promise<ImportSummary> {
    const username = rawUsername.trim();
    if (!USERNAME.test(username)) throw new InvalidUsernameError(username);
    const { games, clock, settings } = this.context;
    const account = await games.account();
    const sameAccount = account?.username.toLowerCase() === username.toLowerCase();
    const known = sameAccount ? await games.listGames() : [];
    const fetched = await this.archive.recentGames(username, { maxGames: settings.maxGames, after: known[0]?.playedAt });
    const knownIds = new Set(known.map((game) => game.id));
    const added = fetched.filter((game) => !knownIds.has(game.id));
    const next = { username, importedAt: clock.now().toISOString() };
    await (sameAccount ? games.saveAccount(next) : games.replaceAccount(next));
    await games.saveGames(added);
    return { added: added.length, total: Math.min(known.length + added.length, settings.maxGames) };
  }
}
