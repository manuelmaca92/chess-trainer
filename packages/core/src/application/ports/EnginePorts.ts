import type { ChessEngine } from '../../domain/engine/ChessEngine';

/** Puerto: arranca el motor solo cuando hace falta (en el celular ocupa memoria y batería). */
export interface EngineLauncher {
  launch(): Promise<ChessEngine>;
}
