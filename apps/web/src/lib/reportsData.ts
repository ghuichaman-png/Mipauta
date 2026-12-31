import type { SupabaseClient } from '@supabase/supabase-js';
import { loadClinicalData } from './clinicalData';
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
    supabase.from('patients').select('id, code, owner_id, active'),
    supabase.from('team_members').select('user_id, display_name'),
  ]);
  const patients = (patientRows ?? []) as { id: string; code: string; owner_id: string; active: boolean }[];
  const owners = new Map((team ?? []).map((m) => [m.user_id as string, m.display_name as string]));

  const { inputs, reviewed } = await loadClinicalData(supabase, patients, today, { historyDays: weeks * 7, notes: false, privileged, includeInactive: true });

  // Zona: región más frecuente entre los ejercicios de las pautas del período (una consulta por tabla).
  const itemIds = inputs.flatMap((i) => i.plan?.items.map((it) => it.id) ?? []);
  const exerciseByItem = new Map<string, string>();
  const regionByExercise = new Map<string, string | null>();
  if (itemIds.length) {
    const { data: items } = await supabase.from('plan_items').select('id, exercise_id').in('id', itemIds);
    for (const i of items ?? []) exerciseByItem.set(i.id as string, i.exercise_id as string);
    const exIds = [...new Set(exerciseByItem.values())];
    const { data: exs } = exIds.length ? await supabase.from('exercises').select('id, body_region').in('id', exIds) : { data: [] };
    for (const e of exs ?? []) regionByExercise.set(e.id as string, (e.body_region as string | null) ?? null);
  }

  const byId = new Map(patients.map((p) => [p.id, p]));
  const reportInputs = inputs.flatMap((input) => {
    const p = byId.get(input.patientId);
    if (!p) return [];
    const regions = (input.plan?.items ?? []).map((it) => regionByExercise.get(exerciseByItem.get(it.id) ?? '') ?? null);
    const zone = input.plan ? (dominantZone(regions) ?? 'Sin zona') : null;
    return [{ code: p.code, ownerId: p.owner_id, zone, input }];
  });

  return buildReport(reportInputs, owners, today, weeks, { now, reviewed });
}
