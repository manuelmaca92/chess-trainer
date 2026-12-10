const LOCALE = 'es-CO';
const ONE_DECIMAL = new Intl.NumberFormat(LOCALE, { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const WHOLE = new Intl.NumberFormat(LOCALE, { maximumFractionDigits: 0 });

/** Formato colombiano: punto para los miles y coma para los decimales (544.434 · 1,8). */
export function formatThousands(value: number): string {
  return WHOLE.format(value);
}

export function formatSeconds(seconds: number | undefined): string {
  if (seconds === undefined) return 'no se puede estimar';
  return `${seconds < 10 ? ONE_DECIMAL.format(seconds) : WHOLE.format(seconds)} s`;
}

export function formatMilliseconds(milliseconds: number): string {
  return formatSeconds(milliseconds / 1000);
}
