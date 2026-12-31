import type { Completion, PlanItem } from './types';
import { treatmentWeek } from './week';

export type Sensation = 'sin_dolor' | 'tirantez_leve' | 'fatiga_muscular' | 'molestia_articular' | 'inestabilidad';

export const SENSATIONS: readonly { value: Sensation; label: string }[] = [
  { value: 'sin_dolor', label: 'Sin dolor' },
  { value: 'tirantez_leve', label: 'Tirantez leve' },
  { value: 'fatiga_muscular', label: 'Fatiga muscular' },
  { value: 'molestia_articular', label: 'Molestia articular' },
  { value: 'inestabilidad', label: 'Inestabilidad' },
];

const DAY_MS = 86_400_000;

function utc(s: string): number {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (!m) throw new Error(`Fecha inválida: ${s}`);
  return Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
}

function fmt(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}

/** El ítem vale en `date` (YYYY-MM-DD) según su vigencia (active_from / active_until). */
export function isItemActive(item: PlanItem, date: string): boolean {
  return (!item.active_from || date >= item.active_from) && (!item.active_until || date <= item.active_until);
}

/** Ítems programados en `date` (YYYY-MM-DD) según su calendario semanal y su vigencia. */
export function itemsForDate<T extends PlanItem>(items: T[], date: string): T[] {
  const dow = new Date(utc(date)).getUTCDay();
  return items.filter((i) => i.schedule.days.includes(dow as never) && isItemActive(i, date));
}

function doneKeys(completions: Completion[]): Set<string> {
  const s = new Set<string>();
  for (const c of completions) if (c.status === 'hecho') s.add(`${c.planItemId}|${c.date}`);
  return s;
}

/**
 * Racha en días programados consecutivos con todos sus ítems 'hecho'.
 * Los días sin programación no cortan; un día pasado programado e incompleto corta;
 * hoy incompleto no corta (ni suma).
 */
export function currentStreak(
  items: PlanItem[],
  completions: Completion[],
  today: string,
  start: string,
): { current: number; best: number } {
  const done = doneKeys(completions);
  const end = utc(today);
  let run = 0;
  let best = 0;
  for (let t = utc(start); t <= end; t += DAY_MS) {
    const date = fmt(t);
    const scheduled = itemsForDate(items, date);
    if (scheduled.length === 0) continue;
    if (scheduled.every((i) => done.has(`${i.id}|${date}`))) {
      run += 1;
      if (run > best) best = run;
    } else if (date !== today) {
      run = 0;
    }
  }
  return { current: run, best };
}

/** Promedio de EVA por semana de tratamiento (1..N desde `start` hasta `today`), 1 decimal; null sin registros. */
export function weeklyPainAverages(
  completions: Completion[],
  start: string,
  today: string,
): { week: number; average: number | null }[] {
  const weeks = treatmentWeek(start, today);
  if (weeks === null) return [];
  const sums = Array.from({ length: weeks }, () => ({ sum: 0, n: 0 }));
  const from = utc(start);
  for (const c of completions) {
    if (c.pain === null || c.pain === undefined) continue;
    const diff = utc(c.date) - from;
    if (diff < 0) continue;
    const idx = Math.floor(diff / DAY_MS / 7);
    if (idx >= weeks) continue;
    sums[idx]!.sum += c.pain;
    sums[idx]!.n += 1;
  }
  return sums.map((s, i) => ({
    week: i + 1,
    average: s.n === 0 ? null : Math.round((s.sum / s.n) * 10) / 10,
  }));
}

/** Estado de los 7 días (lunes a domingo) de la semana que empieza en `weekStartMonday`. */
export function weekStatus(
  items: PlanItem[],
  completions: Completion[],
  weekStartMonday: string,
  today: string,
): { date: string; state: 'hecho' | 'parcial' | 'pendiente' | 'omitido' | 'descanso' }[] {
  const done = doneKeys(completions);
  const from = utc(weekStartMonday);
  return Array.from({ length: 7 }, (_, k) => {
    const date = fmt(from + k * DAY_MS);
    const scheduled = itemsForDate(items, date);
    if (scheduled.length === 0) return { date, state: 'descanso' as const };
    const n = scheduled.filter((i) => done.has(`${i.id}|${date}`)).length;
    if (n === scheduled.length) return { date, state: 'hecho' as const };
    if (n > 0) return { date, state: 'parcial' as const };
    return { date, state: date >= today ? ('pendiente' as const) : ('omitido' as const) };
  });
}
