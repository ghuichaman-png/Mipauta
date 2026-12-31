import { formatHoursWithout, patientSummary, type ClinicalAlert, type PatientClinicalInput } from '@app/shared';
import type { BadgeTone } from '@/components/ui';
import { dayProgress, type DayProgress } from './clinicalData';

export interface AttentionRow {
  patientId: string;
  reason: { tone: BadgeTone; label: string };
  ratePct: number | null;
  /** Avance de los últimos 14 días (mini barras). */
  days: DayProgress[];
}

export interface HomeSummary {
  activePatients: number;
  /** Adherencia del grupo: sesiones hechas ÷ programadas (ventana de 14 días de cada pauta). */
  ratePct: number | null;
  openAlerts: number;
  /** Pacientes con al menos un registro hoy. */
  loggedToday: number;
  unlinked: number;
  /** Pacientes activos sin celular vinculado (para la tarjeta "Por vincular"). */
  unlinkedIds: string[];
  /** Ejercicios programados y hechos por día, sumando a todos los pacientes activos (últimos 14 días). */
  groupDays: DayProgress[];
  attention: AttentionRow[];
  /** Total de pacientes que necesitan atención (antes de aplicar el límite). */
  attentionTotal: number;
}

/** Bajo este porcentaje un paciente sin alertas también aparece en "Necesitan atención". */
export const LOW_ADHERENCE_PCT = 60;

/** Resumen del día para Inicio. Orden: dolor > sin registro > baja adherencia (y dentro, menor adherencia). */
export function buildHomeSummary(inputs: PatientClinicalInput[], open: ClinicalAlert[], today: string, limit = 6): HomeSummary {
  const active = inputs.filter((i) => i.active);
  let scheduled = 0;
  let done = 0;
  let loggedToday = 0;
  const unlinkedIds: string[] = [];
  const group = new Map<string, DayProgress>();
  const rows: (AttentionRow & { rank: number })[] = [];

  for (const input of active) {
    const s = patientSummary(input, today);
    scheduled += s.adherence.scheduled;
    done += s.adherence.done;
    if (input.completions.some((c) => c.date === today)) loggedToday += 1;
    if (!s.linked) unlinkedIds.push(input.patientId);

    const days = dayProgress(input, today);
    for (const d of days) {
      const g = group.get(d.date) ?? { date: d.date, scheduled: 0, done: 0 };
      g.scheduled += d.scheduled;
      g.done += d.done;
      group.set(d.date, g);
    }

    const ratePct = s.adherence.rate === null ? null : Math.round(s.adherence.rate * 100);
    const mine = open.filter((a) => a.patientId === input.patientId);
    const pains = mine.flatMap((a) => (a.kind === 'dolor' ? [a.pain] : []));
    const gap = mine.find((a) => a.kind === 'sin_registro');
    const base = { patientId: input.patientId, ratePct, days };
    if (pains.length) {
      rows.push({ ...base, rank: 0, reason: { tone: 'error', label: `EVA ${Math.max(...pains)}` } });
    } else if (gap && gap.kind === 'sin_registro') {
      rows.push({ ...base, rank: 1, reason: { tone: 'warning', label: formatHoursWithout(gap.hoursWithout) } });
    } else if (mine.some((a) => a.kind === 'dolor_alza')) {
      rows.push({ ...base, rank: 1, reason: { tone: 'warning', label: 'Dolor en alza' } });
    } else if (mine.some((a) => a.kind === 'adherencia_baja')) {
      rows.push({ ...base, rank: 2, reason: { tone: 'warning', label: 'Adherencia baja · 7 días' } });
    } else if (ratePct !== null && ratePct < LOW_ADHERENCE_PCT) {
      rows.push({ ...base, rank: 2, reason: { tone: 'neutral', label: 'Adherencia baja' } });
    }
  }

  rows.sort((a, b) => a.rank - b.rank || (a.ratePct ?? 101) - (b.ratePct ?? 101));
  return {
    activePatients: active.length,
    ratePct: scheduled === 0 ? null : Math.round((done / scheduled) * 100),
    openAlerts: open.length,
    loggedToday,
    unlinked: unlinkedIds.length,
    unlinkedIds,
    groupDays: [...group.values()].sort((a, b) => (a.date < b.date ? -1 : 1)),
    attention: rows.slice(0, limit).map(({ rank: _rank, ...r }) => r),
    attentionTotal: rows.length,
  };
}

/** Región corporal desde la etiqueta de condición ("Rodilla – post LCA" → "Rodilla"), para la silueta. */
export function regionFromCondition(label: string): string {
  return label.split(/\s[–-]\s/)[0]?.trim() ?? '';
}
