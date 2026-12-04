import type { Role } from '@app/shared';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Member } from './db';

/** Miembro activo autenticado (o null). Solo para decidir qué mostrar: RLS sigue siendo la protección real. */
export async function getCurrentMember(supabase: SupabaseClient): Promise<Member | null> {
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;
  const { data } = await supabase.from('team_members').select('display_name, role, active').eq('user_id', user.id).maybeSingle();
  if (!data || !data.active) return null;
  return { userId: user.id, role: data.role as Role, displayName: data.display_name as string };
}
