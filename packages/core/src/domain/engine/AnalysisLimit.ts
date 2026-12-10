/**
 * Cuánto debe pensar el motor. Limitar por nodos da resultados comparables entre equipos:
 * un celular lento tarda más, pero ve lo mismo que un PC rápido. `capped` pone además un tope de
 * tiempo: un equipo rápido llega a los nodos y uno lento se detiene antes, sin hacer esperar.
 */
export type AnalysisLimit =
  | { readonly kind: 'nodes'; readonly nodes: number }
  | { readonly kind: 'depth'; readonly depth: number }
  | { readonly kind: 'time'; readonly milliseconds: number }
  | { readonly kind: 'capped'; readonly nodes: number; readonly milliseconds: number };

export const AnalysisLimit = {
  nodes: (nodes: number): AnalysisLimit => ({ kind: 'nodes', nodes: requirePositiveInteger(nodes, 'nodes') }),
  depth: (depth: number): AnalysisLimit => ({ kind: 'depth', depth: requirePositiveInteger(depth, 'depth') }),
  time: (milliseconds: number): AnalysisLimit => ({
    kind: 'time',
    milliseconds: requirePositiveInteger(milliseconds, 'milliseconds'),
  }),
  /** Hasta `nodes` nodos, pero nunca más de `milliseconds`: lo que llegue primero. */
  capped: (nodes: number, milliseconds: number): AnalysisLimit => ({
    kind: 'capped',
    nodes: requirePositiveInteger(nodes, 'nodes'),
    milliseconds: requirePositiveInteger(milliseconds, 'milliseconds'),
  }),
};

function requirePositiveInteger(value: number, name: string): number {
  if (!Number.isInteger(value) || value <= 0) {
    throw new RangeError(`${name} debe ser un entero positivo (recibido: ${value})`);
  }
  return value;
}
