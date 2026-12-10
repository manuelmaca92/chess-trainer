import type { MoveSound, MoveSounds, SoundPreference } from '../sound/SoundPorts';

/** Un golpe de pieza sobre el tablero: `tone` es el chasquido de la madera, `body` el golpe grave. */
interface Knock {
  readonly gain: number;
  readonly body: number;
  readonly tone: number;
}

interface Note {
  readonly frequency: number;
  readonly gain: number;
  readonly duration: number;
}

const OWN_KNOCK: Knock = { gain: 0.7, body: 190, tone: 1900 };
const OPPONENT_KNOCK: Knock = { gain: 0.55, body: 165, tone: 1500 };
const NOISE_SECONDS = 0.1;
const SILENCE = 0.0001;

/** Recetas de cada sonido: golpes de madera y, para avisar algo especial, notas cortas. */
const RECIPES: Record<MoveSound, (voice: Voice, at: number) => void> = {
  move: (voice, at) => {
    voice.knock(at, OWN_KNOCK);
  },
  'opponent-move': (voice, at) => {
    voice.knock(at, OPPONENT_KNOCK);
  },
  capture: (voice, at) => {
    voice.knock(at, { gain: 0.9, body: 150, tone: 2600 });
    voice.knock(at + 0.04, { gain: 0.5, body: 220, tone: 3400 });
  },
  castle: (voice, at) => {
    voice.knock(at, OWN_KNOCK);
    voice.knock(at + 0.11, { gain: 0.6, body: 175, tone: 1700 });
  },
  check: (voice, at) => {
    voice.knock(at, OWN_KNOCK);
    voice.note(at + 0.03, { frequency: 988, gain: 0.16, duration: 0.3 });
  },
  promotion: (voice, at) => {
    voice.knock(at, OWN_KNOCK);
    voice.note(at + 0.05, { frequency: 659, gain: 0.14, duration: 0.18 });
    voice.note(at + 0.15, { frequency: 988, gain: 0.14, duration: 0.3 });
  },
};

/**
 * Adaptador del puerto MoveSounds: sintetiza los sonidos con Web Audio, sin archivos que descargar
 * ni licencias de terceros, y funciona sin conexión. En iPhone el interruptor de silencio los apaga.
 */
export class WebAudioMoveSounds implements MoveSounds {
  private voice: Voice | undefined;

  constructor(private readonly preference: SoundPreference) {}

  /** iOS solo deja sonar audio activado durante un toque: el primero (o uno tras una llamada) lo despierta. */
  unlockWith(target: EventTarget): void {
    for (const type of ['pointerdown', 'touchend', 'keydown']) {
      target.addEventListener(type, () => {
        this.wake();
      }, { capture: true, passive: true });
    }
  }

  play(sound: MoveSound): void {
    const voice = this.voice;
    if (!this.preference.enabled || voice?.context.state !== 'running') return;
    RECIPES[sound](voice, voice.context.currentTime + 0.005);
  }

  private wake(): void {
    if (!this.preference.enabled || typeof AudioContext === 'undefined') return;
    this.voice ??= Voice.create(new AudioContext());
    if (this.voice.context.state !== 'running') void this.voice.context.resume();
  }
}

/** Los nodos de Web Audio que forman cada sonido; todo pasa por un compresor para no saturar. */
class Voice {
  private constructor(
    readonly context: AudioContext,
    private readonly output: AudioNode,
    private readonly noise: AudioBuffer,
  ) {}

  static create(context: AudioContext): Voice {
    const compressor = new DynamicsCompressorNode(context, { threshold: -12, ratio: 4 });
    compressor.connect(context.destination);
    const output = new GainNode(context, { gain: 0.8 });
    output.connect(compressor);
    return new Voice(context, output, whiteNoise(context));
  }

  knock(at: number, { gain, body, tone }: Knock): void {
    const click = new AudioBufferSourceNode(this.context, { buffer: this.noise });
    const filter = new BiquadFilterNode(this.context, { type: 'bandpass', frequency: tone, Q: 1.4 });
    click.connect(filter).connect(this.envelope(at, gain, 0.045));
    click.start(at);
    click.stop(at + 0.06);

    const thump = new OscillatorNode(this.context, { type: 'triangle', frequency: body });
    thump.frequency.exponentialRampToValueAtTime(body * 0.6, at + 0.08);
    thump.connect(this.envelope(at, gain * 0.9, 0.09));
    thump.start(at);
    thump.stop(at + 0.1);
  }

  note(at: number, { frequency, gain, duration }: Note): void {
    const oscillator = new OscillatorNode(this.context, { type: 'sine', frequency });
    oscillator.connect(this.envelope(at, gain, duration));
    oscillator.start(at);
    oscillator.stop(at + duration + 0.02);
  }

  /** Ataque casi instantáneo y caída exponencial, como un golpe. */
  private envelope(at: number, peak: number, duration: number): GainNode {
    const envelope = new GainNode(this.context, { gain: 0 });
    envelope.gain.setValueAtTime(0, at);
    envelope.gain.linearRampToValueAtTime(peak, at + 0.003);
    envelope.gain.exponentialRampToValueAtTime(SILENCE, at + duration);
    envelope.connect(this.output);
    return envelope;
  }
}

function whiteNoise(context: AudioContext): AudioBuffer {
  const buffer = context.createBuffer(1, Math.ceil(context.sampleRate * NOISE_SECONDS), context.sampleRate);
  const samples = buffer.getChannelData(0);
  for (let index = 0; index < samples.length; index++) samples[index] = Math.random() * 2 - 1;
  return buffer;
}
