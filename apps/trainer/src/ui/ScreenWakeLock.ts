import type { KeepAwake } from '../games/GamesPorts';

/**
 * Screen Wake Lock: la pantalla no se apaga mientras se analiza. El navegador lo suelta al cambiar
 * de app, así que se vuelve a pedir al regresar. Si no está disponible, el análisis sigue igual.
 */
export class ScreenWakeLock implements KeepAwake {
  private sentinel: WakeLockSentinel | undefined;
  private wanted = false;

  constructor() {
    document.addEventListener('visibilitychange', () => {
      if (this.wanted && document.visibilityState === 'visible') void this.request();
    });
  }

  async acquire(): Promise<void> {
    this.wanted = true;
    await this.request();
  }

  async release(): Promise<void> {
    this.wanted = false;
    const sentinel = this.sentinel;
    this.sentinel = undefined;
    await sentinel?.release();
  }

  private async request(): Promise<void> {
    if (!('wakeLock' in navigator)) return;
    try {
      this.sentinel = await navigator.wakeLock.request('screen');
    } catch {
      // Sin permiso o con la batería baja el navegador lo niega: no es un error para el usuario.
    }
  }
}
