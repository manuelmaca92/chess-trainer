import type { MoveSound } from './SoundPorts';

/** Las grabaciones de la app, en `public/sounds/<nombre>.wav`: Impact Sounds de Kenney (CC0), recortadas. */
export const SAMPLES = ['wood-knock', 'wood-knock-low', 'clack', 'glass-tink', 'metal-ting'] as const;

export type SampleName = (typeof SAMPLES)[number];

/** Una grabación que suena `delay` segundos después de la jugada, con un volumen de 0 a 1. */
export interface SoundLayer {
  readonly sample: SampleName;
  readonly delay: number;
  readonly gain: number;
}

const knock = (gain: number, delay = 0): SoundLayer => ({ sample: 'wood-knock', delay, gain });

/**
 * Cada sonido es una mezcla de grabaciones. La pieza sobre el tablero es un golpe de madera; la del rival,
 * uno más grave. La captura suma un chasquido seco, el enroque son dos golpes y el jaque y la coronación
 * añaden un aviso corto (vidrio y metal).
 */
export const SOUND_RECIPES: Readonly<Record<MoveSound, readonly SoundLayer[]>> = {
  move: [knock(0.9)],
  'opponent-move': [{ sample: 'wood-knock-low', delay: 0, gain: 0.85 }],
  capture: [{ sample: 'clack', delay: 0, gain: 0.8 }, knock(0.45)],
  castle: [knock(0.85), { sample: 'wood-knock-low', delay: 0.1, gain: 0.75 }],
  check: [knock(0.85), { sample: 'glass-tink', delay: 0.04, gain: 0.45 }],
  promotion: [knock(0.85), { sample: 'metal-ting', delay: 0.06, gain: 0.4 }],
};
