import { SAMPLES, type SampleName } from '../sound/soundRecipes';

type Download = (url: string) => Promise<ArrayBuffer>;

/** Lo que hace falta de un AudioContext para convertir los archivos en audio listo para sonar. */
export interface AudioDecoder<Buffer> {
  decodeAudioData(data: ArrayBuffer): Promise<Buffer>;
}

/**
 * Las grabaciones de los sonidos: se descargan al abrir la app (el service worker las guarda para usarla sin
 * conexión) y se decodifican una sola vez, cuando ya hay un AudioContext. Una que falle simplemente no suena.
 */
export class AudioSampleBank<Buffer = AudioBuffer> {
  private readonly downloads = new Map<SampleName, Promise<ArrayBuffer | undefined>>();
  private readonly buffers = new Map<SampleName, Buffer>();
  private decoding: Promise<void> | undefined;

  constructor(
    private readonly urlOf: (sample: SampleName) => string,
    private readonly download: Download = fetchBytes,
  ) {}

  prefetch(): void {
    for (const sample of SAMPLES) {
      if (!this.downloads.has(sample)) {
        this.downloads.set(sample, this.download(this.urlOf(sample)).catch(() => undefined));
      }
    }
  }

  decodeWith(decoder: AudioDecoder<Buffer>): Promise<void> {
    this.prefetch();
    this.decoding ??= Promise.all(SAMPLES.map((sample) => this.decode(sample, decoder))).then(() => undefined);
    return this.decoding;
  }

  get(sample: SampleName): Buffer | undefined {
    return this.buffers.get(sample);
  }

  private async decode(sample: SampleName, decoder: AudioDecoder<Buffer>): Promise<void> {
    const bytes = await this.downloads.get(sample);
    if (bytes === undefined) return;
    try {
      this.buffers.set(sample, await decoder.decodeAudioData(bytes));
    } catch {
      // Formato que este navegador no entiende: esa grabación no suena, las demás sí.
    }
  }
}

async function fetchBytes(url: string): Promise<ArrayBuffer> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`No se pudo descargar ${url} (${response.status})`);
  return response.arrayBuffer();
}
