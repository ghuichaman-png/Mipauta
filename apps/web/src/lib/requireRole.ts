import type { Role } from '@app/shared';
import type { SupabaseClient } from '@supabase/supabase-js';

/**
 * Verifica sesión, fila activa en team_members y rol permitido. Lanza Error('No autorizado') si falla.
 * Debe llamarse ANTES de usar el cliente admin (service role) en cualquier Server Action.
 */
export async function requireRole(supabase: SupabaseClient, allowed: Role[]): Promise<{ userId: string; role: Role }> {
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error('No autorizado');

  const { data: member } = await supabase.from('team_members').select('role, active').eq('user_id', user.id).maybeSingle();
  if (!member || !member.active || !allowed.includes(member.role as Role)) throw new Error('No autorizado');
  return { userId: user.id, role: member.role as Role };
}
