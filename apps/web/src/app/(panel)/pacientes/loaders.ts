import type { Role } from '@app/shared';
import type { SupabaseClient } from '@supabase/supabase-js';

/** Tratantes por user_id. Solo coordinador/admin ven a todo el equipo (RLS); el resto no necesita el mapa. */
export async function loadOwnerNames(supabase: SupabaseClient, role: Role | undefined): Promise<Map<string, string> | undefined> {
  if (role !== 'coordinador' && role !== 'admin') return undefined;
  const { data } = await supabase.from('team_members').select('user_id, display_name');
  return new Map((data ?? []).map((m) => [m.user_id as string, m.display_name as string]));
}
