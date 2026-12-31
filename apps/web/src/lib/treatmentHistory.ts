import { adherence, painAverage, type Completion, type PlanItem, type Schedule } from '@app/shared';
import { addDaysISO } from './dates';

/** Historia del tratamiento completo: una fila por pauta y adherencia por semana desde el inicio. */

export interface HistoryPlan {
  id: string;
  start_date: string;
  end_date: string;
}

export interface HistoryItem {
  id: string;
  plan_id: string;
  schedule: Schedule;
  active_from: string | null;
  active_until: string | null;
}

export interface PhaseSummary {
  id: string;
  /** "Pauta 1", "Pauta 2"… en orden de inicio. */
  label: string;
  start: string;
  end: string;
  status: 'terminada' | 'vigente' | 'programada';
  done: number;
  scheduled: number;
  rate: number | null;
  painAvg: number | null;
}

export interface TreatmentWeek {
  week: number;
  start: string;
  end: string;
  done: number;
  scheduled: number;
  rate: number | null;
  /** Empieza una pauta en esta semana (corte de fase). */
  newPlan: boolean;
}

/** Ítems con su vigencia acotada a su pauta (así varias pautas se pueden contar juntas). */
export function clampItems(plans: HistoryPlan[], items: HistoryItem[]): PlanItem[] {
  const byId = new Map(plans.map((p) => [p.id, p]));
  return items.flatMap((i) => {
    const p = byId.get(i.plan_id);
    if (!p) return [];
    const from = i.active_from && i.active_from > p.start_date ? i.active_from : p.start_date;
    const until = i.active_until && i.active_until < p.end_date ? i.active_until : p.end_date;
    return [{ id: i.id, schedule: i.schedule, active_from: from, active_until: until }];
  });
}

export function phaseSummaries(plans: HistoryPlan[], items: HistoryItem[], completions: Completion[], today: string): PhaseSummary[] {
  const sorted = [...plans].sort((a, b) => a.start_date.localeCompare(b.start_date));
  return sorted.map((p, k) => {
    const status = p.start_date > today ? 'programada' : p.end_date < today ? 'terminada' : 'vigente';
    const own = clampItems([p], items.filter((i) => i.plan_id === p.id));
    const ids = new Set(own.map((i) => i.id));
    const mine = completions.filter((c) => ids.has(c.planItemId));
    const to = p.end_date < today ? p.end_date : today;
    const a = status === 'programada' ? { done: 0, scheduled: 0, rate: null } : adherence(own, mine, p.start_date, to);
    return {
      id: p.id,
      label: `Pauta ${k + 1}`,
      start: p.start_date,
      end: p.end_date,
      status,
      done: a.done,
      scheduled: a.scheduled,
      rate: a.rate,
      painAvg: status === 'programada' ? null : painAverage(mine, p.start_date, to),
    };
  });
}

/** Adherencia por semana de tratamiento desde `start` hasta hoy (las últimas `max` semanas). */
export function treatmentWeeks(
  plans: HistoryPlan[],
  items: HistoryItem[],
  completions: Completion[],
  start: string,
  today: string,
  max = 26,
): TreatmentWeek[] {
  if (today < start) return [];
  const clamped = clampItems(plans, items);
  const starts = new Set(plans.map((p) => p.start_date));
  const out: TreatmentWeek[] = [];
  for (let k = 0, wStart = start; wStart <= today; k++, wStart = addDaysISO(wStart, 7)) {
    const wEnd = addDaysISO(wStart, 6);
    const a = adherence(clamped, completions, wStart, wEnd < today ? wEnd : today);
    let newPlan = false;
    for (let d = 0; d < 7; d++) if (k > 0 && starts.has(addDaysISO(wStart, d))) newPlan = true;
    out.push({ week: k + 1, start: wStart, end: wEnd, ...a, newPlan });
  }
  return out.slice(-max);
}
