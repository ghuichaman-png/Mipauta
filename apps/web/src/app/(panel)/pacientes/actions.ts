'use server';

import { patientInput, planInput, planItemInput } from '@app/shared';
import { revalidatePath } from 'next/cache';
import { generateDeviceToken } from '@/lib/deviceToken';
import { fieldErrors } from '@/lib/formErrors';
import { createClient } from '@/lib/supabase/server';

type Errors = Record<string, string>;
export type ActionResult<T = object> = ({ ok: true } & T) | { ok: false; errors: Errors };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const NO_SESSION = { ok: false, errors: { _form: 'Tu sesión expiró. Vuelve a ingresar.' } } as const;
const DENIED = { ok: false, errors: { _form: 'No tienes permiso para esta acción.' } } as const;
const FAILED = { ok: false, errors: { _form: 'No se pudo guardar. Inténtalo de nuevo.' } } as const;
const INVALID = { ok: false, errors: { _form: 'Solicitud inválida.' } } as const;

async function sessionUser() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return { supabase, user };
}

// ---------- Pacientes ----------

export async function createPatient(formData: FormData): Promise<ActionResult<{ id: string; code: string }>> {
  const parsed = patientInput.safeParse({ condition_label: formData.get('condition_label') ?? '' });
  if (!parsed.success) return { ok: false, errors: fieldErrors(parsed.error) };
  const { supabase, user } = await sessionUser();
  if (!user) return NO_SESSION;

  // El código TRX-#### lo asigna la BD (secuencia): no se envía desde aquí.
  const { data, error } = await supabase
    .from('patients')
    .insert({ condition_label: parsed.data.condition_label, owner_id: user.id })
    .select('id, code')
    .single();
  if (error || !data) return error?.code === '42501' ? DENIED : FAILED;
  revalidatePath('/pacientes');
  return { ok: true, id: data.id as string, code: data.code as string };
}

export async function reassignPatient(patientId: string, ownerId: string): Promise<ActionResult> {
  if (!UUID.test(patientId) || !UUID.test(ownerId)) return INVALID;
  const { supabase, user } = await sessionUser();
  if (!user) return NO_SESSION;

  const { data: target } = await supabase.from('team_members').select('role, active').eq('user_id', ownerId).maybeSingle();
  if (!target || !target.active || target.role === 'jefatura') {
    return { ok: false, errors: { _form: 'Ese profesional no puede tener pacientes a cargo.' } };
  }
  // RLS: solo coordinador/admin pueden cambiar el tratante.
  const { data, error } = await supabase.from('patients').update({ owner_id: ownerId }).eq('id', patientId).select('id');
  if (error) return FAILED;
  if (!data || data.length === 0) return DENIED;
  revalidatePath('/pacientes');
  revalidatePath(`/pacientes/${patientId}`);
  return { ok: true };
}

export async function setPatientActive(patientId: string, active: boolean): Promise<ActionResult> {
  if (!UUID.test(patientId)) return INVALID;
  const { supabase, user } = await sessionUser();
  if (!user) return NO_SESSION;
  const { data, error } = await supabase.from('patients').update({ active }).eq('id', patientId).select('id');
  if (error) return FAILED;
  if (!data || data.length === 0) return DENIED;
  revalidatePath('/pacientes');
  revalidatePath(`/pacientes/${patientId}`);
  return { ok: true };
}

// ---------- Pautas ----------

export async function createPlan(patientId: string, formData: FormData): Promise<ActionResult<{ id: string }>> {
  if (!UUID.test(patientId)) return INVALID;
  const parsed = planInput.safeParse({ start_date: formData.get('start_date'), end_date: formData.get('end_date') });
  if (!parsed.success) return { ok: false, errors: fieldErrors(parsed.error) };
  const { supabase, user } = await sessionUser();
  if (!user) return NO_SESSION;

  const { start_date, end_date } = parsed.data;
  const { data: overlapping } = await supabase
    .from('plans')
    .select('id')
    .eq('patient_id', patientId)
    .lte('start_date', end_date)
    .gte('end_date', start_date)
    .limit(1);
  if (overlapping && overlapping.length > 0) {
    return { ok: false, errors: { start_date: 'Ya existe una pauta que se cruza con esas fechas' } };
  }

  const { data, error } = await supabase.from('plans').insert({ patient_id: patientId, start_date, end_date }).select('id').single();
  if (error || !data) return error?.code === '42501' ? DENIED : FAILED;
  revalidatePath(`/pacientes/${patientId}`);
  return { ok: true, id: data.id as string };
}

function itemColumns(v: ReturnType<typeof planItemInput.parse>) {
  return {
    sets: v.sets ?? null,
    reps: v.reps ?? null,
    duration_seconds: v.duration_seconds ?? null,
    hold_seconds: v.hold_seconds ?? null,
    schedule: { kind: 'weekdays', days: [...new Set(v.schedule.days)].sort() },
    notes: v.notes ?? null,
  };
}

export async function addPlanItem(planId: string, input: unknown): Promise<ActionResult<{ id: string }>> {
  if (!UUID.test(planId)) return INVALID;
  const parsed = planItemInput.safeParse(input);
  if (!parsed.success) return { ok: false, errors: fieldErrors(parsed.error) };
  const { supabase, user } = await sessionUser();
  if (!user) return NO_SESSION;

  const { data: last } = await supabase
    .from('plan_items')
    .select('position')
    .eq('plan_id', planId)
    .order('position', { ascending: false })
    .limit(1);
  const position = last && last.length > 0 ? (last[0]!.position as number) + 1 : 0;

  const { data, error } = await supabase
    .from('plan_items')
    .insert({ plan_id: planId, exercise_id: parsed.data.exercise_id, position, ...itemColumns(parsed.data) })
    .select('id')
    .single();
  if (error || !data) return error?.code === '42501' ? DENIED : FAILED;
  revalidatePath('/pacientes/[id]', 'page');
  return { ok: true, id: data.id as string };
}

export async function updatePlanItem(itemId: string, input: unknown): Promise<ActionResult> {
  if (!UUID.test(itemId)) return INVALID;
  const parsed = planItemInput.safeParse(input);
  if (!parsed.success) return { ok: false, errors: fieldErrors(parsed.error) };
  const { supabase, user } = await sessionUser();
  if (!user) return NO_SESSION;

  const { data, error } = await supabase.from('plan_items').update(itemColumns(parsed.data)).eq('id', itemId).select('id');
  if (error) return FAILED;
  if (!data || data.length === 0) return DENIED;
  revalidatePath('/pacientes/[id]', 'page');
  return { ok: true };
}

export async function removePlanItem(itemId: string): Promise<ActionResult> {
  if (!UUID.test(itemId)) return INVALID;
  const { supabase, user } = await sessionUser();
  if (!user) return NO_SESSION;
  const { data, error } = await supabase.from('plan_items').delete().eq('id', itemId).select('id');
  if (error) return FAILED;
  if (!data || data.length === 0) return DENIED;
  revalidatePath('/pacientes/[id]', 'page');
  return { ok: true };
}

/** `orderedIds`: ids de los ítems de la pauta en el orden deseado. */
export async function reorderPlanItems(planId: string, orderedIds: string[]): Promise<ActionResult> {
  if (!UUID.test(planId) || orderedIds.length > 200 || !orderedIds.every((i) => UUID.test(i))) return INVALID;
  const { supabase, user } = await sessionUser();
  if (!user) return NO_SESSION;

  for (const [position, id] of orderedIds.entries()) {
    const { error } = await supabase.from('plan_items').update({ position }).eq('id', id).eq('plan_id', planId);
    if (error) return FAILED;
  }
  revalidatePath('/pacientes/[id]', 'page');
  return { ok: true };
}

// ---------- Vinculación del celular (QR) ----------

const LINK_DAYS = 7;

export async function createDeviceLink(
  patientId: string,
): Promise<{ ok: true; qrPayload: string; expiresAt: string } | { ok: false; error: string }> {
  if (!UUID.test(patientId)) return { ok: false, error: 'Solicitud inválida.' };
  const { supabase, user } = await sessionUser();
  if (!user) return { ok: false, error: 'Tu sesión expiró. Vuelve a ingresar.' };

  // Solo con permiso de escritura sobre el paciente (RLS: dueño, coordinador o admin).
  const { data: patient } = await supabase.from('patients').select('id, active').eq('id', patientId).maybeSingle();
  if (!patient) return { ok: false, error: 'No tienes permiso para esta acción.' };
  if (!patient.active) return { ok: false, error: 'El paciente está dado de alta.' };

  // 1) Revoca los QR anteriores sin usar. Si falla, no se emite uno nuevo (falla cerrado).
  const { error: revokeError } = await supabase
    .from('device_links')
    .update({ revoked_at: new Date().toISOString() })
    .eq('patient_id', patientId)
    .is('used_at', null)
    .is('revoked_at', null);
  if (revokeError) return { ok: false, error: 'No se pudo generar el código. Inténtalo de nuevo.' };

  // 2) Token nuevo: en BD solo el hash; el token viaja una sola vez en la respuesta.
  const { token, hash } = generateDeviceToken();
  const expiresAt = new Date(Date.now() + LINK_DAYS * 86_400_000).toISOString();
  const { error } = await supabase
    .from('device_links')
    .insert({ patient_id: patientId, qr_token_hash: hash, expires_at: expiresAt, created_by: user.id });
  if (error) return { ok: false, error: 'No se pudo generar el código. Inténtalo de nuevo.' };

  return { ok: true, qrPayload: `kinepulso://vincular?t=${token}`, expiresAt };
}
