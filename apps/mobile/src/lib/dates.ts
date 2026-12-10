// Fechas YYYY-MM-DD sin zona horaria; "hoy" siempre en America/Santiago.
const DAYS = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
const MONTHS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const DAY_MS = 86_400_000;

function utc(s: string): number {
  const [y, m, d] = s.split('-').map(Number);
  return Date.UTC(y!, m! - 1, d!);
}
function fmt(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}

/** Fecha de hoy en Chile (YYYY-MM-DD). */
export function todayCL(now: Date = new Date()): string {
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: 'America/Santiago',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(now);
  } catch {
    // Sin soporte de zonas horarias: fecha local del dispositivo.
    const p = (n: number) => String(n).padStart(2, '0');
    return `${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())}`;
  }
}

export function addDays(date: string, n: number): string {
  return fmt(utc(date) + n * DAY_MS);
}

/** Lunes de la semana de `date` (el domingo cuenta como último día de la semana). */
export function mondayOf(date: string): string {
  const dow = new Date(utc(date)).getUTCDay();
  return addDays(date, -((dow + 6) % 7));
}

/** "Lunes, 7 dic" */
export function formatLongDate(date: string): string {
  const d = new Date(utc(date));
  return `${DAYS[d.getUTCDay()]}, ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`;
}

/** "30 nov – 6 dic" */
export function formatRange(from: string, to: string): string {
  const f = new Date(utc(from));
  const t = new Date(utc(to));
  return `${f.getUTCDate()} ${MONTHS[f.getUTCMonth()]} – ${t.getUTCDate()} ${MONTHS[t.getUTCMonth()]}`;
}

/** "26 nov" */
export function formatShortDate(date: string): string {
  const d = new Date(utc(date));
  return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`;
}
