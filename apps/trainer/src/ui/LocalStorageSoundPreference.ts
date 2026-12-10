import type { SoundPreference } from '../sound/SoundPorts';

const KEY = 'chess-trainer:sonido';

/** Guarda la preferencia de sonido en el navegador. Si no hay almacenamiento, vale mientras la app siga abierta. */
export class LocalStorageSoundPreference implements SoundPreference {
  private value: boolean;

  constructor(private readonly storage: Pick<Storage, 'getItem' | 'setItem'> | undefined = browserStorage()) {
    this.value = readSafely(storage) !== 'off';
  }

  get enabled(): boolean {
    return this.value;
  }

  setEnabled(enabled: boolean): void {
    this.value = enabled;
    try {
      this.storage?.setItem(KEY, enabled ? 'on' : 'off');
    } catch {
      // Navegación privada o almacenamiento lleno: la preferencia dura solo esta visita.
    }
  }
}

function readSafely(storage: Pick<Storage, 'getItem'> | undefined): string | null {
  try {
    return storage?.getItem(KEY) ?? null;
  } catch {
    return null;
  }
}

function browserStorage(): Storage | undefined {
  try {
    return typeof localStorage === 'undefined' ? undefined : localStorage;
  } catch {
    return undefined;
  }
}
