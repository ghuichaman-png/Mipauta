import {
  formatHoursWithout,
  itemsForDate,
  patientAlerts,
  patientSummary,
  type AdherenceLevel,
  type ClinicalAlert,
  type PatientClinicalInput,
  type PlanItem,
  type Schedule,
} from '@app/shared';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { BadgeTone } from '@/components/ui';
import { addDaysISO } from './dates';

/** Días de registros que se cargan (la racha y "mejor marca" se calculan dentro de esta ventana). */
export const HISTORY_DAYS = 28;

export interface ClinicalRows {
  patients: { id: string; active: boolean; pain_alert_min?: number | null }[];
  plans: { id: string; patient_id: string; start_date: string; end_date: string }[];
  items: { id: string; plan_id: string; schedule: Schedule; active_from?: string | null; active_until?: string | null }[];
  completions: {
    id: string;
    plan_item_id: string;
    session_date: string;
    status: string;
    pain: number | null;
    note?: string | null;
    sensations?: string[] | null;
    created_at: string;
  }[];
  devices: { patient_id: string; linked_at: string; active: boolean }[];
}

/** Arma los inputs de lógica clínica desde filas planas (sin consultas). */
export function buildClinicalInputs(rows: ClinicalRows, today: string, historyDays: number = HISTORY_DAYS): PatientClinicalInput[] {
  const historyStart = addDaysISO(today, -(historyDays - 1));
  // Todas las pautas del paciente que tocan la ventana (no solo la vigente): la historia no se pierde al cambiar de pauta.
  const plansByPatient = new Map<string, ClinicalRows['plans']>();
  for (const p of rows.plans) {
    if (p.end_date < historyStart || p.start_date > today) continue;
    plansByPatient.set(p.patient_id, [...(plansByPatient.get(p.patient_id) ?? []), p]);
  }
  const planById = new Map(rows.plans.map((p) => [p.id, p]));
  const itemsByPlan = new Map<string, PlanItem[]>();
  for (const i of rows.items) {
    const plan = planById.get(i.plan_id);
    if (!plan) continue;
    const list = itemsByPlan.get(i.plan_id) ?? [];
    // Vigencia acotada a su pauta: así, al reunir varias pautas, los días entre ellas no tienen ítems.
    const from = i.active_from && i.active_from > plan.start_date ? i.active_from : plan.start_date;
    const until = i.active_until && i.active_until < plan.end_date ? i.active_until : plan.end_date;
    list.push({ id: i.id, schedule: i.schedule, active_from: from, active_until: until });
    itemsByPlan.set(i.plan_id, list);
  }
  const completionsByItem = new Map<string, ClinicalRows['completions']>();
  for (const c of rows.completions) {
    const list = completionsByItem.get(c.plan_item_id) ?? [];
    list.push(c);
    completionsByItem.set(c.plan_item_id, list);
  }
  const linkedAt = new Map<string, string>();
  for (const d of rows.devices) {
    if (!d.active) continue;
    const prev = linkedAt.get(d.patient_id);
    if (!prev || d.linked_at > prev) linkedAt.set(d.patient_id, d.linked_at);
  }

  return rows.patients.map((patient) => {
    const plans = plansByPatient.get(patient.id) ?? [];
    const items = plans.flatMap((p) => itemsByPlan.get(p.id) ?? []);
    const current = plans.find((p) => p.start_date <= today && today <= p.end_date) ?? null;
    const first = plans.reduce<string | null>((m, p) => (m === null || p.start_date < m ? p.start_date : m), null);
    const last = plans.reduce<string | null>((m, p) => (m === null || p.end_date > m ? p.end_date : m), null);
    const completions = items
      .flatMap((i) => completionsByItem.get(i.id) ?? [])
      .map((c) => ({
        id: c.id,
        planItemId: c.plan_item_id,
        date: c.session_date,
        status: (c.status === 'hecho' ? 'hecho' : 'no_pude') as 'hecho' | 'no_pude',
        pain: c.pain,
        createdAt: c.created_at,
        note: c.note ?? null,
        sensations: c.sensations ?? [],
      }))
      .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.createdAt < b.createdAt ? -1 : 1));
    return {
      patientId: patient.id,
      active: patient.active,
      deviceLinkedAt: linkedAt.get(patient.id) ?? null,
      painAlertMin: patient.pain_alert_min ?? null,
      plan: first && last ? { start: first > historyStart ? first : historyStart, end: last, items } : null,
      currentPlan: current ? { start: current.start_date, end: current.end_date } : null,
      completions,
    };
  });
}

export interface DayProgress {
  date: string;
  /** Ejercicios programados ese día (dentro de la pauta). */
  scheduled: number;
  done: number;
}

/** Avance por día de los últimos `days` días (el último es hoy), a partir de los registros ya cargados. */
export function dayProgress(input: PatientClinicalInput, today: string, days: number = 14): DayProgress[] {
  const out: DayProgress[] = [];
  for (let k = days - 1; k >= 0; k--) {
    const date = addDaysISO(today, -k);
    const plan = input.plan;
    const scheduled = plan && date >= plan.start && date <= plan.end ? itemsForDate(plan.items, date) : [];
    const done = scheduled.filter((i) => input.completions.some((c) => c.planItemId === i.id && c.date === date && c.status === 'hecho')).length;
    out.push({ date, scheduled: scheduled.length, done });
  }
  return out;
}

/** Cumplimiento por ejercicio de la pauta en los últimos `days` días (hecho / programado); null si no estuvo programado. */
export function itemRates(input: PatientClinicalInput, today: string, days: number = 14): Map<string, number | null> {
  const out = new Map<string, number | null>();
  const plan = input.plan;
  if (!plan) return out;
  for (const item of plan.items) {
    let scheduled = 0;
    let done = 0;
    for (let k = days - 1; k >= 0; k--) {
      const date = addDaysISO(today, -k);
      if (date < plan.start || date > plan.end || !itemsForDate([item], date).length) continue;
      scheduled += 1;
      if (input.completions.some((c) => c.planItemId === item.id && c.date === date && c.status === 'hecho')) done += 1;
    }
    out.set(item.id, scheduled === 0 ? null : done / scheduled);
  }
  return out;
}

export interface ListStatus {
  ratePct: number | null;
  /** Avance de los últimos 14 días (mini barras). */
  days: DayProgress[];
  /** EVA promedio de los últimos 14 días. */
  painAvg: number | null;
  level: AdherenceLevel;
  streak: number;
  badge: { tone: BadgeTone; label: string };
}

/** Alertas abiertas (no revisadas) del paciente. */
export function openAlerts(input: PatientClinicalInput, reviewed: Set<string>, now: Date, today: string): ClinicalAlert[] {
  return patientAlerts(input, now, today).filter((a) => !reviewed.has(a.key));
}

/** Estado para la lista: dolor abierto > sin registro abierto > sin vincular > al día. */
export function listStatus(input: PatientClinicalInput, reviewed: Set<string>, today: string, now: Date): ListStatus {
  const summary = patientSummary(input, today);
  const open = openAlerts(input, reviewed, now, today);
  const ratePct = summary.adherence.rate === null ? null : Math.round(summary.adherence.rate * 100);
  const base = {
    ratePct,
    days: dayProgress(input, today),
    painAvg: summary.painAvg14,
    level: summary.adherence.level,
    streak: summary.streak.current,
  };

  const pains = open.flatMap((a) => (a.kind === 'dolor' ? [a.pain] : []));
  if (pains.length > 0) return { ...base, badge: { tone: 'error', label: `EVA ${Math.max(...pains)}` } };
  const gap = open.find((a) => a.kind === 'sin_registro');
  if (gap && gap.kind === 'sin_registro') {
    return { ...base, badge: { tone: 'warning', label: formatHoursWithout(gap.hoursWithout) } };
  }
  if (open.some((a) => a.kind === 'dolor_alza')) return { ...base, badge: { tone: 'warning', label: 'Dolor en alza' } };
  if (open.some((a) => a.kind === 'adherencia_baja')) return { ...base, badge: { tone: 'warning', label: 'Adherencia baja' } };
  if (!summary.linked) return { ...base, badge: { tone: 'neutral', label: 'Sin vincular' } };
  return { ...base, badge: { tone: 'success', label: 'Al día' } };
}

export interface ClinicalData {
  inputs: PatientClinicalInput[];
  reviewed: Set<string>;
  /** Inicio del primer plan de cada paciente (para la semana de tratamiento). */
  treatmentStart: Map<string, string>;
}

/** Una consulta por tabla (con `in(...)`), sin N+1. RLS decide qué ve cada rol. */
export async function loadClinicalData(
  supabase: SupabaseClient,
  patients: { id: string; active: boolean; pain_alert_min?: number | null }[],
  today: string,
  opts: {
    withReviews?: boolean;
    /** Días de registros a cargar (por defecto 28). */
    historyDays?: number;
    /** false: no se leen notas ni sensaciones (reportes). */
    notes?: boolean;
    /** Cliente con privilegios para leer dispositivos y revisiones (reportes de jefatura); solo tras requireRole. */
    privileged?: SupabaseClient;
    /** true: también pacientes dados de alta (reportes: su historia cuenta en el período). */
    includeInactive?: boolean;
  } = {},
): Promise<ClinicalData> {
  const historyDays = opts.historyDays ?? HISTORY_DAYS;
  const priv = opts.privileged ?? supabase;
  const active = opts.includeInactive ? patients : patients.filter((p) => p.active);
  if (active.length === 0) return { inputs: [], reviewed: new Set(), treatmentStart: new Map() };
  const ids = active.map((p) => p.id);

  const [{ data: plans }, { data: devices }, reviews] = await Promise.all([
    supabase.from('plans').select('id, patient_id, start_date, end_date').in('patient_id', ids),
    priv.from('patient_devices').select('patient_id, linked_at, active').in('patient_id', ids).eq('active', true),
    opts.withReviews === false
      ? Promise.resolve({ data: [] as { alert_key: string }[] })
      : priv.from('alert_reviews').select('alert_key').in('patient_id', ids),
  ]);
  const allPlans = (plans ?? []) as ClinicalRows['plans'];
  const treatmentStart = new Map<string, string>();
  for (const p of allPlans) {
    const prev = treatmentStart.get(p.patient_id);
    if (!prev || p.start_date < prev) treatmentStart.set(p.patient_id, p.start_date);
  }
  const historyStart = addDaysISO(today, -(historyDays - 1));
  const planRows = allPlans.filter((p) => p.start_date <= today && p.end_date >= historyStart);
  const planIds = planRows.map((p) => p.id);
  const { data: itemData } = planIds.length
    ? await supabase.from('plan_items').select('id, plan_id, schedule, active_from, active_until').in('plan_id', planIds)
    : { data: [] };
  const items = (itemData ?? []) as ClinicalRows['items'];
  const itemIds = items.map((i) => i.id);
  const { data: compData } = itemIds.length
    ? await supabase
        .from('completions')
        .select(opts.notes === false ? 'id, plan_item_id, session_date, status, pain, created_at' : 'id, plan_item_id, session_date, status, pain, note, sensations, created_at')
        .in('plan_item_id', itemIds)
        .gte('session_date', historyStart)
    : { data: [] };

  const inputs = buildClinicalInputs(
    {
      patients: active,
      plans: planRows,
      items,
      completions: (compData ?? []) as unknown as ClinicalRows['completions'],
      devices: (devices ?? []) as ClinicalRows['devices'],
    },
    today,
    historyDays,
  );
  return {
    inputs,
    reviewed: new Set(((reviews.data ?? []) as { alert_key: string }[]).map((r) => r.alert_key)),
    treatmentStart,
  };
}
