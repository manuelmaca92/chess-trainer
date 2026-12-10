import type { StartingLevel } from './TrainerPorts';

/** Solo fijan el punto de partida: con una desviación inicial alta, el rating se ajusta en pocos puzzles. */
export const STARTING_LEVELS: readonly StartingLevel[] = [
  { label: 'Estoy empezando', description: 'Conozco las reglas y poco más', rating: 800 },
  { label: 'Aficionado', description: 'Juego de vez en cuando', rating: 1200 },
  { label: 'Intermedio', description: 'Juego seguido y conozco la táctica básica', rating: 1500 },
  { label: 'Avanzado', description: 'Juego torneos o estudio con frecuencia', rating: 1900 },
];
