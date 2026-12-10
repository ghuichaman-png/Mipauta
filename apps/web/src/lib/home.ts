import { formatHoursWithout, patientSummary, type ClinicalAlert, type PatientClinicalInput } from '@app/shared';
import type { BadgeTone } from '@/components/ui';

export interface AttentionRow {
  patientId: string;
  reason: { tone: BadgeTone; label: string };
  ratePct: number | null;
}

export interface HomeSummary {
  activePatients: number;
  /** Adherencia del grupo: sesiones hechas ÷ programadas (ventana de 14 días de cada pauta). */
  ratePct: number | null;
  openAlerts: number;
  /** Pacientes con al menos un registro hoy. */
  loggedToday: number;
  unlinked: number;
  attention: AttentionRow[];
}

/** Bajo este porcentaje un paciente sin alertas también aparece en "Necesitan atención". */
export const LOW_ADHERENCE_PCT = 60;

/** Resumen del día para Inicio. Orden: dolor > sin registro > baja adherencia (y dentro, menor adherencia). */
export function buildHomeSummary(inputs: PatientClinicalInput[], open: ClinicalAlert[], today: string, limit = 6): HomeSummary {
  const active = inputs.filter((i) => i.active);
  let scheduled = 0;
  let done = 0;
  let loggedToday = 0;
  let unlinked = 0;
  const rows: (AttentionRow & { rank: number })[] = [];

  for (const input of active) {
    const s = patientSummary(input, today);
    scheduled += s.adherence.scheduled;
    done += s.adherence.done;
    if (input.completions.some((c) => c.date === today)) loggedToday += 1;
    if (!s.linked) unlinked += 1;

    const ratePct = s.adherence.rate === null ? null : Math.round(s.adherence.rate * 100);
    const mine = open.filter((a) => a.patientId === input.patientId);
    const pains = mine.flatMap((a) => (a.kind === 'dolor' ? [a.pain] : []));
    const gap = mine.find((a) => a.kind === 'sin_registro');
    if (pains.length) {
      rows.push({ patientId: input.patientId, ratePct, rank: 0, reason: { tone: 'error', label: `EVA ${Math.max(...pains)}` } });
    } else if (gap && gap.kind === 'sin_registro') {
      rows.push({ patientId: input.patientId, ratePct, rank: 1, reason: { tone: 'warning', label: formatHoursWithout(gap.hoursWithout) } });
    } else if (ratePct !== null && ratePct < LOW_ADHERENCE_PCT) {
      rows.push({ patientId: input.patientId, ratePct, rank: 2, reason: { tone: 'neutral', label: 'Adherencia baja' } });
    }
  }

  rows.sort((a, b) => a.rank - b.rank || (a.ratePct ?? 101) - (b.ratePct ?? 101));
  return {
    activePatients: active.length,
    ratePct: scheduled === 0 ? null : Math.round((done / scheduled) * 100),
    openAlerts: open.length,
    loggedToday,
    unlinked,
    attention: rows.slice(0, limit).map(({ rank: _rank, ...r }) => r),
  };
}
