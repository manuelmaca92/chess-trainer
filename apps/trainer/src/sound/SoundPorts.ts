/** Qué suena al mover una pieza, de más a menos importante cuando una jugada es varias cosas a la vez. */
export type MoveSound = 'check' | 'promotion' | 'capture' | 'castle' | 'move' | 'opponent-move';

/** Puerto de salida: reproduce el sonido de una jugada (en el navegador, grabaciones reproducidas con Web Audio). */
export interface MoveSounds {
  play(sound: MoveSound): void;
}

/** Preferencia del usuario: sonido activado o no. Se recuerda entre visitas. */
export interface SoundPreference {
  readonly enabled: boolean;
  setEnabled(enabled: boolean): void;
}
