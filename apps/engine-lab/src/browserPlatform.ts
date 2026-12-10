import type { DeviceInfo, ScreenLock } from './BenchmarkPresenter';

/** `deviceMemory` solo existe en navegadores Chromium; no está en los tipos estándar del DOM. */
interface NavigatorWithMemory extends Navigator {
  readonly deviceMemory?: number;
}

const NO_LOCK: ScreenLock = { release: () => Promise.resolve() };

export function readDeviceInfo(): DeviceInfo {
  const browserNavigator = navigator as NavigatorWithMemory;
  return {
    userAgent: browserNavigator.userAgent,
    logicalCores: browserNavigator.hardwareConcurrency,
    memoryGb: browserNavigator.deviceMemory,
    crossOriginIsolated: globalThis.crossOriginIsolated,
  };
}

/**
 * Evita que la pantalla se apague durante la prueba: con la pantalla apagada el sistema
 * frena el navegador y la medición no sirve. La Wake Lock API solo existe en contextos
 * seguros (HTTPS o localhost); por la red local se sigue sin ella.
 */
export async function keepScreenOn(): Promise<ScreenLock> {
  if (!('wakeLock' in navigator)) return NO_LOCK;
  try {
    const sentinel = await navigator.wakeLock.request('screen');
    return { release: () => sentinel.release() };
  } catch {
    return NO_LOCK;
  }
}
