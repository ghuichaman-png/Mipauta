import type { SupabaseClient } from '@supabase/supabase-js';
import { loadClinicalData } from './clinicalData';
import { addDaysISO } from './dates';
import { buildReport, dominantZone, type Report } from './reports';

export const REPORT_WEEKS = [4, 12] as const;

export function parseWeeks(v: string | undefined): number {
  return v === '12' ? 12 : 4;
}

/**
 * Datos agregados del servicio (sin notas ni sensaciones). `supabase` es el cliente del usuario (RLS decide qué
 * pacientes ve); `privileged` solo se usa para leer dispositivos y revisiones de esos mismos pacientes
 * (jefatura no las lee por RLS pero necesita "% vinculados" y "alertas abiertas"). Llamar solo tras requireRole.
 */
export async function loadReport(
  supabase: SupabaseClient,
  privileged: SupabaseClient,
  weeks: number,
  now: Date,
  today: string,
): Promise<Report> {
  const [{ data: patientRows }, { data: team }] = await Promise.all([
    supabase.from('patients').select('id, code, owner_id, active, pain_alert_min'),
    supabase.from('team_members').select('user_id, display_name'),
  ]);
  const patients = (patientRows ?? []) as { id: string; code: string; owner_id: string; active: boolean; pain_alert_min: number | null }[];
  const owners = new Map((team ?? []).map((m) => [m.user_id as string, m.display_name as string]));

  const { inputs, reviewed } = await loadClinicalData(supabase, patients, today, { historyDays: weeks * 7, notes: false, privileged, includeInactive: true });

  // Zona: región más frecuente entre los ejercicios de las pautas del período (una consulta por tabla).
  const itemIds = inputs.flatMap((i) => i.plan?.items.map((it) => it.id) ?? []);
  const exerciseByItem = new Map<string, string>();
  const planByItem = new Map<string, string>();
  const regionByExercise = new Map<string, string | null>();
  if (itemIds.length) {
    const { data: items } = await supabase.from('plan_items').select('id, exercise_id, plan_id').in('id', itemIds);
    for (const i of items ?? []) {
      exerciseByItem.set(i.id as string, i.exercise_id as string);
      planByItem.set(i.id as string, i.plan_id as string);
    }
    const exIds = [...new Set(exerciseByItem.values())];
    const { data: exs } = exIds.length ? await supabase.from('exercises').select('id, body_region').in('id', exIds) : { data: [] };
    for (const e of exs ?? []) regionByExercise.set(e.id as string, (e.body_region as string | null) ?? null);
  }

  // Protocolo: por fila, el de la pauta más reciente que tocó el período; en el grupo "Por protocolo",
  // cada sesión cuenta para el protocolo de su propia pauta.
  const periodStart = addDaysISO(today, -(weeks * 7 - 1));
  const ids = patients.map((p) => p.id);
  const { data: planRows } = ids.length
    ? await supabase.from('plans').select('id, patient_id, start_date, end_date, protocol_id').in('patient_id', ids)
    : { data: [] };
  const latest = new Map<string, { start: string; protocolId: string | null }>();
  const protocolByPlan = new Map((planRows ?? []).map((pl) => [pl.id as string, (pl.protocol_id as string | null) ?? null]));
  for (const pl of planRows ?? []) {
    if ((pl.start_date as string) > today || (pl.end_date as string) < periodStart) continue;
    const prev = latest.get(pl.patient_id as string);
    if (!prev || (pl.start_date as string) > prev.start) latest.set(pl.patient_id as string, { start: pl.start_date as string, protocolId: (pl.protocol_id as string | null) ?? null });
  }
  const protocolIds = [...new Set([...protocolByPlan.values()].flatMap((id) => (id ? [id] : [])))];
  const { data: protocolRows } = protocolIds.length ? await supabase.from('protocols').select('id, name').in('id', protocolIds) : { data: [] };
  const protocolName = new Map((protocolRows ?? []).map((p) => [p.id as string, p.name as string]));

  const byId = new Map(patients.map((p) => [p.id, p]));
  const reportInputs = inputs.flatMap((input) => {
    const p = byId.get(input.patientId);
    if (!p) return [];
    const regions = (input.plan?.items ?? []).map((it) => regionByExercise.get(exerciseByItem.get(it.id) ?? '') ?? null);
    const zone = input.plan ? (dominantZone(regions) ?? 'Sin zona') : null;
    const pid = latest.get(input.patientId)?.protocolId;
    const protocolByItem = new Map(
      (input.plan?.items ?? []).map((it) => {
        const prot = protocolByPlan.get(planByItem.get(it.id) ?? '') ?? null;
        return [it.id, prot ? (protocolName.get(prot) ?? null) : null] as const;
      }),
    );
    return [{ code: p.code, ownerId: p.owner_id, zone, protocol: pid ? (protocolName.get(pid) ?? null) : null, protocolByItem, input }];
  });

  return buildReport(reportInputs, owners, today, weeks, { now, reviewed });
}
