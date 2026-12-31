import { adherence, adherenceLevel, patientAlerts, type PatientClinicalInput } from '@app/shared';
import { addDaysISO } from './dates';

export interface ReportInput {
  code: string;
  ownerId: string;
  /** Región corporal dominante de la pauta vigente; null si no hay pauta o ninguna región. */
  zone: string | null;
  /** Protocolo de la pauta más reciente del período; null si salió de una pauta sin protocolo. */
  protocol?: string | null;
  /** Protocolo de la pauta de cada ítem (null = sin protocolo), para repartir las sesiones en "Por protocolo". */
  protocolByItem?: Map<string, string | null>;
  input: PatientClinicalInput;
}

export interface ReportGroup {
  name: string;
  patients: number;
  done: number;
  scheduled: number;
  rate: number | null;
  painAvg: number | null;
  openAlerts: number;
}

export interface ReportRow {
  code: string;
  zone: string;
  owner: string;
  protocol: string;
  ratePct: number | null;
  done: number;
  scheduled: number;
  painAvg: number | null;
  linked: boolean;
  /** Dado de alta (aparece porque tuvo sesiones en el período). */
  discharged: boolean;
}

export interface Report {
  period: { start: string; end: string; weeks: number };
  kpis: {
    activePatients: number;
    linkedPct: number | null;
    adherenceRate: number | null;
    adherenceDone: number;
    adherenceScheduled: number;
    optimaPct: number | null;
    painAvg: number | null;
    openAlerts: number;
  };
  weekly: { start: string; end: string; scheduled: number; done: number; rate: number | null }[];
  byOwner: ReportGroup[];
  byZone: ReportGroup[];
  byProtocol: ReportGroup[];
  rows: ReportRow[];
}

const NO_ZONE = 'Sin pauta';
const NO_OWNER = 'Sin tratante';
const NO_PROTOCOL = 'Sin protocolo';

/** Región más frecuente (empate: orden alfabético); null si no hay ninguna. */
export function dominantZone(regions: (string | null | undefined)[]): string | null {
  const counts = new Map<string, number>();
  for (const r of regions) if (r) counts.set(r, (counts.get(r) ?? 0) + 1);
  let best: string | null = null;
  for (const [name, n] of counts) {
    if (best === null || n > counts.get(best)! || (n === counts.get(best) && name < best)) best = name;
  }
  return best;
}

const round1 = (n: number) => Math.round(n * 10) / 10;

interface Stats {
  p: ReportInput;
  done: number;
  scheduled: number;
  painSum: number;
  painN: number;
  alerts: number;
}

function aggregate(name: string, list: Stats[]): ReportGroup {
  const done = list.reduce((s, x) => s + x.done, 0);
  const scheduled = list.reduce((s, x) => s + x.scheduled, 0);
  const painN = list.reduce((s, x) => s + x.painN, 0);
  const painSum = list.reduce((s, x) => s + x.painSum, 0);
  return {
    name,
    patients: list.length,
    done,
    scheduled,
    rate: scheduled === 0 ? null : done / scheduled,
    painAvg: painN === 0 ? null : round1(painSum / painN),
    openAlerts: list.reduce((s, x) => s + x.alerts, 0),
  };
}

/**
 * Por protocolo: cada sesión programada, hecha o con dolor cuenta para el protocolo de la pauta de su ítem.
 * Un paciente que pasó de un protocolo a otro aparece en los dos. Alertas y pacientes sin sesiones van al de la fila.
 */
function groupByProtocol(stats: Stats[], start: string, today: string, rowProtocol: (s: Stats) => string): ReportGroup[] {
  const parts = new Map<string, Stats[]>();
  const push = (k: string, st: Stats) => parts.set(k, [...(parts.get(k) ?? []), st]);
  for (const s of stats) {
    const plan = s.p.input.plan;
    const map = s.p.protocolByItem;
    if (!plan || !map) {
      push(rowProtocol(s), s);
      continue;
    }
    const names = new Set(plan.items.map((it) => map.get(it.id) ?? NO_PROTOCOL));
    const from = plan.start > start ? plan.start : start;
    const to = plan.end < today ? plan.end : today;
    const row = rowProtocol(s);
    let placed = false;
    let rowPlaced = false;
    for (const name of names) {
      const items = plan.items.filter((it) => (map.get(it.id) ?? NO_PROTOCOL) === name);
      const ids = new Set(items.map((it) => it.id));
      const a = from <= to ? adherence(items, s.p.input.completions, from, to) : { done: 0, scheduled: 0 };
      let painSum = 0;
      let painN = 0;
      for (const c of s.p.input.completions) {
        if (!ids.has(c.planItemId) || c.pain === null || c.pain === undefined || c.date < start || c.date > today) continue;
        painSum += c.pain;
        painN += 1;
      }
      const alerts = name === row ? s.alerts : 0;
      if (a.scheduled === 0 && painN === 0 && !alerts) continue;
      push(name, { p: s.p, done: a.done, scheduled: a.scheduled, painSum, painN, alerts });
      placed = true;
      if (name === row) rowPlaced = true;
    }
    // Que cada paciente cuente en algún grupo, y sus alertas en el protocolo de su fila.
    if (!rowPlaced && (!placed || s.alerts > 0)) push(row, { p: s.p, done: 0, scheduled: 0, painSum: 0, painN: 0, alerts: s.alerts });
  }
  return [...parts.entries()].map(([k, v]) => aggregate(k, v)).sort((a, b) => a.name.localeCompare(b.name, 'es'));
}

function groupBy(stats: Stats[], keyOf: (s: Stats) => string): ReportGroup[] {
  const map = new Map<string, Stats[]>();
  for (const s of stats) {
    const k = keyOf(s);
    map.set(k, [...(map.get(k) ?? []), s]);
  }
  return [...map.entries()].map(([k, v]) => aggregate(k, v)).sort((a, b) => a.name.localeCompare(b.name, 'es'));
}

/** Reporte agregado del servicio para las últimas `weeks` semanas (7*weeks días terminando hoy). Sin notas. */
export function buildReport(
  patients: ReportInput[],
  ownersById: Map<string, string>,
  today: string,
  weeks: number,
  opts: { now: Date; reviewed: Set<string> },
): Report {
  const start = addDaysISO(today, -(weeks * 7 - 1));
  const active = patients.filter((p) => p.input.active);

  const all: Stats[] = patients.map((p) => {
    const plan = p.input.plan;
    let done = 0;
    let scheduled = 0;
    if (plan) {
      const from = plan.start > start ? plan.start : start;
      const to = plan.end < today ? plan.end : today;
      if (from <= to) ({ done, scheduled } = adherence(plan.items, p.input.completions, from, to));
    }
    let painSum = 0;
    let painN = 0;
    for (const c of p.input.completions) {
      if (c.pain === null || c.pain === undefined || c.date < start || c.date > today) continue;
      painSum += c.pain;
      painN += 1;
    }
    const alerts = patientAlerts(p.input, opts.now, today).filter((a) => !opts.reviewed.has(a.key)).length;
    return { p, done, scheduled, painSum, painN, alerts };
  });
  // Activos, más los dados de alta que tuvieron sesiones en el período (su historia no desaparece con el alta).
  const stats = all.filter((s) => s.p.input.active || s.scheduled > 0);

  const withSessions = stats.filter((s) => s.scheduled > 0);
  const total = aggregate('', stats);
  const linked = active.filter((p) => p.input.deviceLinkedAt !== null).length;

  const weekly = Array.from({ length: weeks }, (_, k) => {
    const wStart = addDaysISO(start, k * 7);
    const wEnd = addDaysISO(wStart, 6);
    let done = 0;
    let scheduled = 0;
    for (const { p } of stats) {
      const plan = p.input.plan;
      if (!plan) continue;
      const from = plan.start > wStart ? plan.start : wStart;
      const to = plan.end < wEnd ? plan.end : wEnd;
      const lim = to < today ? to : today;
      if (from > lim) continue;
      const a = adherence(plan.items, p.input.completions, from, lim);
      done += a.done;
      scheduled += a.scheduled;
    }
    return { start: wStart, end: wEnd, scheduled, done, rate: scheduled === 0 ? null : done / scheduled };
  });

  const ownerName = (s: Stats) => ownersById.get(s.p.ownerId) ?? NO_OWNER;
  const zoneName = (s: Stats) => s.p.zone ?? NO_ZONE;
  const protocolName = (s: Stats) => s.p.protocol ?? NO_PROTOCOL;

  return {
    period: { start, end: today, weeks },
    kpis: {
      activePatients: active.length,
      linkedPct: active.length === 0 ? null : Math.round((linked / active.length) * 100),
      adherenceRate: total.rate,
      adherenceDone: total.done,
      adherenceScheduled: total.scheduled,
      optimaPct:
        withSessions.length === 0
          ? null
          : Math.round((withSessions.filter((s) => adherenceLevel(s.done / s.scheduled) === 'optima').length / withSessions.length) * 100),
      painAvg: total.painAvg,
      openAlerts: total.openAlerts,
    },
    weekly,
    byOwner: groupBy(stats, ownerName),
    byZone: groupBy(stats, zoneName),
    byProtocol: groupByProtocol(stats, start, today, protocolName),
    rows: stats
      .map((s) => ({
        code: s.p.code,
        zone: zoneName(s),
        owner: ownerName(s),
        protocol: protocolName(s),
        ratePct: s.scheduled === 0 ? null : Math.round((s.done / s.scheduled) * 100),
        done: s.done,
        scheduled: s.scheduled,
        painAvg: s.painN === 0 ? null : round1(s.painSum / s.painN),
        linked: s.p.input.deviceLinkedAt !== null,
        discharged: !s.p.input.active,
      }))
      .sort((a, b) => a.code.localeCompare(b.code)),
  };
}

/** CSV para Excel: separador `;`, BOM UTF-8, CRLF. Neutraliza celdas que empiezan con = + - @ (inyección de fórmulas). */
export function toCsv(rows: (string | number | boolean | null)[][]): string {
  const cell = (v: string | number | boolean | null): string => {
    if (v === null) return '';
    let s = String(v);
    if (typeof v === 'string' && /^[=+\-@]/.test(s)) s = `'${s}`;
    return /[;"\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return '\uFEFF' + rows.map((r) => r.map(cell).join(';') + '\r\n').join('');
}
