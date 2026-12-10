const LOCALE = 'es-CO';
const TIME = new Intl.DateTimeFormat(LOCALE, { hour: 'numeric', minute: '2-digit' });
const DATE = new Intl.DateTimeFormat(LOCALE, { day: 'numeric', month: 'long' });

/** "hoy a las 6:30 p. m.", "mañana a las 9:00 a. m." o "el 14 de diciembre". */
export function formatDue(isoDate: string, now: Date = new Date()): string {
  const due = new Date(isoDate);
  if (due.getTime() <= now.getTime()) return 'ahora';
  const days = calendarDaysBetween(now, due);
  if (days === 0) return `hoy a las ${TIME.format(due)}`;
  if (days === 1) return `mañana a las ${TIME.format(due)}`;
  return `el ${DATE.format(due)}`;
}

function calendarDaysBetween(from: Date, to: Date): number {
  const start = new Date(from.getFullYear(), from.getMonth(), from.getDate());
  const end = new Date(to.getFullYear(), to.getMonth(), to.getDate());
  return Math.round((end.getTime() - start.getTime()) / 86_400_000);
}
