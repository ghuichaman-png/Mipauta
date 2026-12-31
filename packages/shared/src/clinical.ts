import { adherence } from './adherence';
import { currentStreak, itemsForDate } from './patientProgress';
import type { Completion, PlanItem } from './types';

export type AdherenceLevel = 'optima' | 'media' | 'baja' | null;

export type ClinicalAlert =
  | {
      kind: 'dolor';
      key: string;
      patientId: string;
      completionId: string;
      planItemId: string;
      date: string;
      pain: number;
      severity: 'alta' | 'aguda';
      note: string | null;
      sensations: string[];
    }
  | { kind: 'sin_registro'; key: string; patientId: string; lastActivity: string; hoursWithout: number }
  /** Hizo menos de la mitad de lo programado en los últimos 7 días (con al menos 3 sesiones programadas). */
  | { kind: 'adherencia_baja'; key: string; patientId: string; done: number; scheduled: number; since: string }
  /** El dolor sube en sus últimos 3 días con registro, aún bajo el umbral de alerta. */
  | { kind: 'dolor_alza'; key: string; patientId: string; completionId: string; date: string; values: number[] };

export interface PatientClinicalInput {
  patientId: string;
  active: boolean;
  /** ISO; null = sin vincular */
  deviceLinkedAt: string | null;
  /**
   * Programación del paciente. Puede reunir varias pautas seguidas: cada ítem trae su vigencia
   * (active_from / active_until, acotada a su pauta), así que los días entre pautas no tienen ítems.
   */
  plan: { start: string; end: string; items: PlanItem[] } | null;
  /** EVA desde la que se alerta dolor para este paciente; null o ausente = 6. */
  painAlertMin?: number | null;
  /** Pauta que incluye hoy, si plan reúne varias. Ausente = se usa plan (una sola pauta). */
  currentPlan?: { start: string; end: string } | null;
  completions: (Completion & { id: string; createdAt: string; note: string | null; sensations: string[] })[];
}

const DAY_MS = 86_400_000;
const HOUR_MS = 3_600_000;
const WINDOW_DAYS = 14;
const PAIN_ALERT_MIN = 6;
const PAIN_ACUTE_MIN = 7;
const HOURS_THRESHOLD = 48;
const LOW_ADHERENCE_DAYS = 7;
const LOW_ADHERENCE_RATE = 0.5;
const LOW_ADHERENCE_MIN_SESSIONS = 3;
const RISING_MIN_DELTA = 2;
const RISING_MIN_LAST = 4;

function utc(s: string): number {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (!m) throw new Error(`Fecha inválida: ${s}`);
  return Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
}

function fmt(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}

function addDays(date: string, n: number): string {
  return fmt(utc(date) + n * DAY_MS);
}

/** Ventana de adherencia: últimos `days` días hasta hoy (o fin de pauta), sin pasar del inicio de la pauta. */
export function adherenceWindow(
  planStart: string,
  planEnd: string,
  today: string,
  days: number = WINDOW_DAYS,
): { start: string; end: string } | null {
  if (today < planStart) return null;
  const end = today < planEnd ? today : planEnd;
  const back = addDays(end, -(days - 1));
  return { start: back > planStart ? back : planStart, end };
}

export function adherenceLevel(rate: number | null): AdherenceLevel {
  if (rate === null) return null;
  if (rate >= 0.8) return 'optima';
  if (rate >= 0.5) return 'media';
  return 'baja';
}

/** Promedio de EVA (1 decimal) de los registros con dolor en [start, end]; null sin registros. */
export function painAverage(completions: Completion[], start: string, end: string): number | null {
  let sum = 0;
  let n = 0;
  for (const c of completions) {
    if (c.pain === null || c.pain === undefined) continue;
    if (c.date < start || c.date > end) continue;
    sum += c.pain;
    n += 1;
  }
  return n === 0 ? null : Math.round((sum / n) * 10) / 10;
}

export function formatHoursWithout(h: number): string {
  if (h < 72) return '48h sin registro';
  if (h < 96) return '72h sin registro';
  return `${Math.floor(h / 24)} días sin registro`;
}

function lastScheduledBefore(items: PlanItem[], start: string, end: string, today: string): string | null {
  const last = addDays(today, -1);
  const upTo = last < end ? last : end;
  for (let t = utc(upTo); t >= utc(start); t -= DAY_MS) {
    const d = fmt(t);
    if (itemsForDate(items, d).length > 0) return d;
  }
  return null;
}

export function patientAlerts(input: PatientClinicalInput, now: Date, today: string): ClinicalAlert[] {
  if (!input.active) return [];
  const alerts: ClinicalAlert[] = [];

  const painFrom = addDays(today, -(WINDOW_DAYS - 1));
  const painMin = input.painAlertMin ?? PAIN_ALERT_MIN;
  for (const c of input.completions) {
    if (c.pain === null || c.pain === undefined || c.pain < painMin) continue;
    if (c.date < painFrom || c.date > today) continue;
    alerts.push({
      kind: 'dolor',
      key: `dolor:${c.id}`,
      patientId: input.patientId,
      completionId: c.id,
      planItemId: c.planItemId,
      date: c.date,
      pain: c.pain,
      severity: c.pain >= Math.max(PAIN_ACUTE_MIN, painMin) ? 'aguda' : 'alta',
      note: c.note,
      sensations: c.sensations,
    });
  }

  const plan = input.plan;
  const current = input.currentPlan === undefined ? plan : input.currentPlan;
  if (input.deviceLinkedAt && plan && current && today >= current.start && today <= current.end) {
    const lastSession = lastScheduledBefore(plan.items, plan.start, plan.end, today);
    if (lastSession && !input.completions.some((c) => c.date === lastSession)) {
      let lastRecord: string | null = null;
      for (const c of input.completions) if (!lastRecord || c.createdAt > lastRecord) lastRecord = c.createdAt;
      const lastActivity = lastRecord ?? input.deviceLinkedAt;
      const hours = (now.getTime() - new Date(lastActivity).getTime()) / HOUR_MS;
      if (hours > HOURS_THRESHOLD) {
        alerts.push({
          kind: 'sin_registro',
          key: `sin_registro:${input.patientId}:${lastRecord ? lastRecord.slice(0, 10) : 'nunca'}`,
          patientId: input.patientId,
          lastActivity,
          hoursWithout: Math.floor(hours),
        });
      }
    }
  }

  // Adherencia baja en los últimos 7 días cerrados (hasta ayer), si no hay ya una alerta de "sin registro".
  if (
    input.deviceLinkedAt &&
    plan &&
    current &&
    today >= current.start &&
    today <= current.end &&
    !alerts.some((a) => a.kind === 'sin_registro')
  ) {
    const end = addDays(today, -1);
    // Desde que vinculó el celular: antes no podía registrar.
    const linked = input.deviceLinkedAt.slice(0, 10);
    const start = [addDays(today, -LOW_ADHERENCE_DAYS), current.start, linked].sort().at(-1)!;
    if (start <= end) {
      const a = adherence(plan.items, input.completions, start, end);
      if (a.scheduled >= LOW_ADHERENCE_MIN_SESSIONS && a.rate !== null && a.rate < LOW_ADHERENCE_RATE) {
        alerts.push({
          kind: 'adherencia_baja',
          // Una por semana (lunes): si se revisa, no vuelve a salir hasta la semana siguiente.
          key: `adherencia_baja:${input.patientId}:${mondayOf(today)}`,
          patientId: input.patientId,
          done: a.done,
          scheduled: a.scheduled,
          since: start,
        });
      }
    }
  }

  // Dolor en alza: el máximo de cada día con EVA, en sus últimos 3 días con registro, sube cada vez.
  const byDay = new Map<string, { pain: number; id: string }>();
  for (const c of input.completions) {
    if (c.pain === null || c.pain === undefined || c.date < painFrom || c.date > today) continue;
    const prev = byDay.get(c.date);
    if (!prev || c.pain > prev.pain) byDay.set(c.date, { pain: c.pain, id: c.id });
  }
  const last3 = [...byDay.entries()].sort((a, b) => a[0].localeCompare(b[0])).slice(-3);
  if (last3.length === 3) {
    const v = last3.map(([, x]) => x.pain);
    const [lastDate, last] = last3[2]!;
    if (v[0]! < v[1]! && v[1]! < v[2]! && v[2]! - v[0]! >= RISING_MIN_DELTA && v[2]! >= RISING_MIN_LAST && v[2]! < painMin) {
      alerts.push({ kind: 'dolor_alza', key: `dolor_alza:${last.id}`, patientId: input.patientId, completionId: last.id, date: lastDate, values: v });
    }
  }
  return alerts;
}

function mondayOf(date: string): string {
  const dow = new Date(utc(date)).getUTCDay();
  return addDays(date, dow === 0 ? -6 : 1 - dow);
}

export function patientSummary(
  input: PatientClinicalInput,
  today: string,
): {
  adherence: { scheduled: number; done: number; rate: number | null; level: AdherenceLevel };
  painAvg14: number | null;
  streak: { current: number; best: number };
  linked: boolean;
} {
  const plan = input.plan;
  // Últimos 14 días hasta hoy: si la pauta ya terminó, sin sesiones programadas (no la adherencia de su final).
  const win = plan ? adherenceWindow(plan.start, today, today) : null;
  const a = plan && win ? adherence(plan.items, input.completions, win.start, win.end) : { scheduled: 0, done: 0, rate: null };
  return {
    adherence: { ...a, level: adherenceLevel(a.rate) },
    painAvg14: painAverage(input.completions, addDays(today, -(WINDOW_DAYS - 1)), today),
    streak: plan ? currentStreak(plan.items, input.completions, today, plan.start) : { current: 0, best: 0 },
    linked: input.deviceLinkedAt !== null,
  };
}
