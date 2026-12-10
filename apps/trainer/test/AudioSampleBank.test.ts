import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { SAMPLES, SOUND_RECIPES, type SampleName } from '../src/sound/soundRecipes';
import { AudioSampleBank, type AudioDecoder } from '../src/ui/AudioSampleBank';

const urlOf = (sample: SampleName): string => `sounds/${sample}.wav`;

/** Descarga de mentira: devuelve el nombre del archivo como bytes y registra cada petición. */
function fakeDownloads(failing: readonly string[] = []): { requested: string[]; download: (url: string) => Promise<ArrayBuffer> } {
  const requested: string[] = [];
  const download = (url: string): Promise<ArrayBuffer> => {
    requested.push(url);
    return failing.includes(url) ? Promise.reject(new Error('sin conexión')) : Promise.resolve(new TextEncoder().encode(url).buffer);
  };
  return { requested, download };
}

/** "Decodifica" devolviendo el texto de los bytes; puede fallar con algunos archivos. */
function fakeDecoder(unsupported: readonly string[] = []): AudioDecoder<string> & { calls: number } {
  return {
    calls: 0,
    decodeAudioData(data: ArrayBuffer): Promise<string> {
      this.calls++;
      const text = new TextDecoder().decode(data);
      return unsupported.includes(text) ? Promise.reject(new Error('formato no soportado')) : Promise.resolve(`audio de ${text}`);
    },
  };
}

describe('AudioSampleBank', () => {
  it('descarga cada grabación una sola vez y la deja lista tras decodificarla', async () => {
    const { requested, download } = fakeDownloads();
    const bank = new AudioSampleBank<string>(urlOf, download);
    const decoder = fakeDecoder();

    bank.prefetch();
    bank.prefetch();
    expect(bank.get('wood-knock')).toBeUndefined();
    await bank.decodeWith(decoder);
    await bank.decodeWith(decoder);

    expect(requested).toEqual(SAMPLES.map(urlOf));
    expect(decoder.calls).toBe(SAMPLES.length);
    expect(bank.get('wood-knock')).toBe('audio de sounds/wood-knock.wav');
  });

  it('una grabación que no se descarga o no se entiende no suena, pero las demás sí', async () => {
    const { download } = fakeDownloads(['sounds/clack.wav']);
    const bank = new AudioSampleBank<string>(urlOf, download);

    await bank.decodeWith(fakeDecoder(['sounds/glass-tink.wav']));

    expect(bank.get('clack')).toBeUndefined();
    expect(bank.get('glass-tink')).toBeUndefined();
    expect(bank.get('metal-ting')).toBe('audio de sounds/metal-ting.wav');
  });
});

describe('Recetas de sonido', () => {
  it('cada sonido empieza en el momento de la jugada y no se pasa de volumen', () => {
    for (const layers of Object.values(SOUND_RECIPES)) {
      expect(layers[0]?.delay).toBe(0);
      for (const layer of layers) {
        expect(layer.gain).toBeGreaterThan(0);
        expect(layer.gain).toBeLessThanOrEqual(1);
      }
    }
  });

  it('todas las grabaciones existen en la app y todas se usan en algún sonido', () => {
    const used = new Set(Object.values(SOUND_RECIPES).flatMap((layers) => layers.map((layer) => layer.sample)));

    expect([...used].sort()).toEqual([...SAMPLES].sort());
    for (const sample of SAMPLES) expect(existsSync(join(__dirname, '../public/sounds', `${sample}.wav`))).toBe(true);
  });
});
