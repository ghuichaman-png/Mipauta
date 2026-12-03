import type { Schedule } from './types';

const DAY_MS = 86_400_000;

/** Parsea YYYY-MM-DD como UTC para evitar desfases de zona horaria. */
function parseDate(s: string): number {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (!m) throw new Error(`Fecha inválida: ${s}`);
  return Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
}

function formatDate(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}

/** Fechas (YYYY-MM-DD, ascendentes, inclusivas) en las que el calendario programa sesión. */
export function scheduledDates(schedule: Schedule, start: string, end: string): string[] {
  const from = parseDate(start);
  const to = parseDate(end);
  if (to < from) return [];
  const days = new Set<number>(schedule.days);
  const out: string[] = [];
  for (let t = from; t <= to; t += DAY_MS) {
    if (days.has(new Date(t).getUTCDay())) out.push(formatDate(t));
  }
  return out;
}
