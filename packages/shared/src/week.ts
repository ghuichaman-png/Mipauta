import type { Weekday } from './types';

const DAY_MS = 86_400_000;
const DAY_LABELS: Record<Weekday, string> = { 0: 'Dom', 1: 'Lun', 2: 'Mar', 3: 'Mié', 4: 'Jue', 5: 'Vie', 6: 'Sáb' };
const MONDAY_FIRST: Weekday[] = [1, 2, 3, 4, 5, 6, 0];

function utc(s: string): number {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (!m) throw new Error(`Fecha inválida: ${s}`);
  return Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
}

/** "3 series · 12 reps · 3s pausa". Omite valores vacíos o en 0. */
export function formatDose(i: {
  sets?: number | null;
  reps?: number | null;
  duration_seconds?: number | null;
  hold_seconds?: number | null;
}): string {
  const parts: string[] = [];
  if (i.sets) parts.push(`${i.sets} ${i.sets === 1 ? 'serie' : 'series'}`);
  if (i.reps) parts.push(`${i.reps} reps`);
  if (i.duration_seconds) parts.push(`${i.duration_seconds}s`);
  if (i.hold_seconds) parts.push(`${i.hold_seconds}s pausa`);
  return parts.length ? parts.join(' · ') : '—';
}

/** [1,3,5] -> "Lun · Mié · Vie"; los 7 días -> "Diario". */
export function formatDays(days: Weekday[]): string {
  const set = new Set(days);
  if (set.size === 7) return 'Diario';
  return MONDAY_FIRST.filter((d) => set.has(d))
    .map((d) => DAY_LABELS[d])
    .join(' · ');
}

/** Semana de tratamiento 1-based; null si `today` es anterior a `start`. Fechas YYYY-MM-DD. */
export function treatmentWeek(start: string, today: string): number | null {
  const diff = utc(today) - utc(start);
  if (diff < 0) return null;
  return Math.floor(diff / DAY_MS / 7) + 1;
}
