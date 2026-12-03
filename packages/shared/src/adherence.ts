import { scheduledDates } from './schedule';
import type { Completion, PlanItem } from './types';

/**
 * Adherencia = sesiones "hecho" / sesiones programadas en [start, end].
 * Un mismo ítem y fecha cuenta una sola vez; registros fuera de la programación no suman.
 * Sin sesiones programadas, rate es null.
 */
export function adherence(
  items: PlanItem[],
  completions: Completion[],
  start: string,
  end: string,
): { scheduled: number; done: number; rate: number | null } {
  const scheduledKeys = new Set<string>();
  for (const item of items) {
    for (const date of scheduledDates(item.schedule, start, end)) {
      scheduledKeys.add(`${item.id}|${date}`);
    }
  }

  const doneKeys = new Set<string>();
  for (const c of completions) {
    if (c.status !== 'hecho') continue;
    const key = `${c.planItemId}|${c.date}`;
    if (scheduledKeys.has(key)) doneKeys.add(key);
  }

  const scheduled = scheduledKeys.size;
  const done = doneKeys.size;
  return { scheduled, done, rate: scheduled === 0 ? null : done / scheduled };
}
