'use server';

import { revalidatePath } from 'next/cache';
import { siteUrl } from '@/lib/authLinks';
import { inviteInput, memberPatch, violatesSelfProtection } from '@/lib/memberInput';
import { requireRole } from '@/lib/requireRole';
import { createAdminClient } from '@/lib/supabase/admin';
import { createClient } from '@/lib/supabase/server';

export type MemberResult = { ok: true } | { ok: false; error: string };

const UNAUTHORIZED: MemberResult = { ok: false, error: 'No autorizado' };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Invita por correo y crea la fila en team_members. Solo admin; la service key no se toca antes de verificarlo. */
export async function inviteMember(input: { email: string; display_name: string; role: string }): Promise<MemberResult> {
  const supabase = await createClient();
  try {
    await requireRole(supabase, ['admin']);
  } catch {
    return UNAUTHORIZED;
  }

  const parsed = inviteInput.safeParse(input);
  if (!parsed.success) return { ok: false, error: 'Revisa el correo, el nombre y el rol.' };
  const { email, display_name, role } = parsed.data;

  const admin = createAdminClient();
  const { data, error } = await admin.auth.admin.inviteUserByEmail(email, {
    data: { display_name },
    redirectTo: `${siteUrl()}/definir-clave`,
  });
  if (error || !data.user) return { ok: false, error: 'No se pudo enviar la invitación. ¿El correo ya está registrado?' };

  const { error: insertError } = await admin
    .from('team_members')
    .insert({ user_id: data.user.id, display_name, role, active: true });
  if (insertError) {
    await admin.auth.admin.deleteUser(data.user.id); // sin fila de equipo no sirve: evita cuentas huérfanas
    return { ok: false, error: 'No se pudo crear al profesional. Inténtalo de nuevo.' };
  }
  revalidatePath('/usuarios');
  return { ok: true };
}

/** Cambia rol, estado o nombre. Solo admin (RLS también lo exige). */
export async function updateMember(
  userId: string,
  patch: { role?: string; active?: boolean; display_name?: string },
): Promise<MemberResult> {
  const supabase = await createClient();
  let caller: { userId: string };
  try {
    caller = await requireRole(supabase, ['admin']);
  } catch {
    return UNAUTHORIZED;
  }

  const parsed = memberPatch.safeParse(patch);
  if (!UUID.test(userId) || !parsed.success) return { ok: false, error: 'Solicitud inválida.' };
  if (violatesSelfProtection(caller.userId, userId, parsed.data)) {
    return { ok: false, error: 'No puedes quitarte el rol de administración ni desactivarte a ti mismo.' };
  }

  // Cliente del usuario: la política RLS de admin basta; no hace falta la service key.
  const { data, error } = await supabase.from('team_members').update(parsed.data).eq('user_id', userId).select('user_id');
  if (error || !data || data.length === 0) return { ok: false, error: 'No se pudo actualizar.' };
  revalidatePath('/usuarios');
  revalidatePath('/equipo');
  return { ok: true };
}
