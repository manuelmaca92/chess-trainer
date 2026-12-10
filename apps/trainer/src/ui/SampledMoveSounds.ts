import type { MoveSound, MoveSounds, SoundPreference } from '../sound/SoundPorts';
import { SOUND_RECIPES, type SoundLayer } from '../sound/soundRecipes';
import type { AudioSampleBank } from './AudioSampleBank';

/** Volumen general: deja margen para que dos grabaciones juntas no saturen. */
const MASTER_GAIN = 0.8;
/** Se programa cada sonido un instante en el futuro para que no se corte su inicio. */
const LOOKAHEAD_SECONDS = 0.005;

interface Output {
  readonly context: AudioContext;
  readonly master: GainNode;
}

/**
 * Adaptador del puerto MoveSounds: mezcla las grabaciones de cada receta con Web Audio, que suena sin retraso.
 * En iPhone el interruptor de silencio del teléfono también las apaga.
 */
export class SampledMoveSounds implements MoveSounds {
  private output: Output | undefined;

  constructor(
    private readonly preference: SoundPreference,
    private readonly samples: AudioSampleBank,
  ) {}

  /** iOS solo deja sonar audio activado durante un toque: el primero (o uno tras una llamada) lo despierta. */
  unlockWith(target: EventTarget): void {
    for (const type of ['pointerdown', 'touchend', 'keydown']) {
      target.addEventListener(type, () => {
        this.wake();
      }, { capture: true, passive: true });
    }
  }

  play(sound: MoveSound): void {
    const output = this.output;
    if (!this.preference.enabled || output?.context.state !== 'running') return;
    const at = output.context.currentTime + LOOKAHEAD_SECONDS;
    for (const layer of SOUND_RECIPES[sound]) this.playLayer(output, layer, at);
  }

  private playLayer({ context, master }: Output, { sample, delay, gain }: SoundLayer, at: number): void {
    const buffer = this.samples.get(sample);
    if (buffer === undefined) return;
    const source = new AudioBufferSourceNode(context, { buffer });
    source.connect(new GainNode(context, { gain })).connect(master);
    source.start(at + delay);
  }

  private wake(): void {
    if (!this.preference.enabled || typeof AudioContext === 'undefined') return;
    this.output ??= openOutput(new AudioContext());
    void this.samples.decodeWith(this.output.context);
    if (this.output.context.state !== 'running') void this.output.context.resume();
  }
}

function openOutput(context: AudioContext): Output {
  const master = new GainNode(context, { gain: MASTER_GAIN });
  master.connect(context.destination);
  return { context, master };
}
