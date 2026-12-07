import type { Role } from '@app/shared';
import type { SupabaseClient } from '@supabase/supabase-js';
import { listStatus, loadClinicalData, type ListStatus } from '@/lib/clinicalData';
import { todayISO } from '@/lib/dates';

/** Tratantes por user_id. Solo coordinador/admin ven a todo el equipo (RLS); el resto no necesita el mapa. */
export async function loadOwnerNames(supabase: SupabaseClient, role: Role | undefined): Promise<Map<string, string> | undefined> {
  if (role !== 'coordinador' && role !== 'admin') return undefined;
  const { data } = await supabase.from('team_members').select('user_id, display_name');
  return new Map((data ?? []).map((m) => [m.user_id as string, m.display_name as string]));
}

/** Adherencia y estado por paciente activo para la lista (una consulta por tabla). */
export async function loadListStatuses(supabase: SupabaseClient, patients: { id: string; active: boolean }[]): Promise<Map<string, ListStatus>> {
  const today = todayISO();
  const { inputs, reviewed } = await loadClinicalData(supabase, patients, today);
  const now = new Date();
  return new Map(inputs.map((i) => [i.patientId, listStatus(i, reviewed, today, now)]));
}
