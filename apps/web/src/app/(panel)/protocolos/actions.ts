'use server';

import { planItemInput, protocolInput, protocolPhaseInput } from '@app/shared';
import { revalidatePath } from 'next/cache';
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

const text = (fd: FormData, k: string) => {
  const v = fd.get(k);
  return typeof v === 'string' && v.trim() !== '' ? v : null;
};

function revalidate(protocolId?: string) {
  revalidatePath('/protocolos');
  if (protocolId) revalidatePath(`/protocolos/${protocolId}`);
}

// ---------- Protocolos ----------

export async function createProtocol(formData: FormData): Promise<ActionResult<{ id: string }>> {
  const parsed = protocolInput.safeParse({ name: formData.get('name'), description: text(formData, 'description') });
  if (!parsed.success) return { ok: false, errors: fieldErrors(parsed.error) };
  const { supabase, user } = await sessionUser();
  if (!user) return NO_SESSION;
  const { data, error } = await supabase
    .from('protocols')
    .insert({ name: parsed.data.name, description: parsed.data.description ?? null, created_by: user.id })
    .select('id')
    .single();
  if (error || !data) return error?.code === '42501' ? DENIED : FAILED;
  revalidate();
  return { ok: true, id: data.id as string };
}

export async function updateProtocol(id: string, formData: FormData): Promise<ActionResult> {
  if (!UUID.test(id)) return INVALID;
  const parsed = protocolInput.safeParse({ name: formData.get('name'), description: text(formData, 'description') });
  if (!parsed.success) return { ok: false, errors: fieldErrors(parsed.error) };
  const { supabase, user } = await sessionUser();
  if (!user) return NO_SESSION;
  const { data, error } = await supabase
    .from('protocols')
    .update({ name: parsed.data.name, description: parsed.data.description ?? null })
    .eq('id', id)
    .select('id');
  if (error) return FAILED;
  if (!data || data.length === 0) return DENIED;
  revalidate(id);
  return { ok: true };
}

export async function setProtocolActive(id: string, active: boolean): Promise<ActionResult> {
  if (!UUID.test(id)) return INVALID;
  const { supabase, user } = await sessionUser();
  if (!user) return NO_SESSION;
  const { data, error } = await supabase.from('protocols').update({ active }).eq('id', id).select('id');
  if (error) return FAILED;
  if (!data || data.length === 0) return DENIED;
  revalidate(id);
  return { ok: true };
}

// ---------- Fases ----------

export async function addPhase(protocolId: string, formData: FormData): Promise<ActionResult<{ id: string }>> {
  if (!UUID.test(protocolId)) return INVALID;
  const parsed = protocolPhaseInput.safeParse({ name: formData.get('name'), weeks: formData.get('weeks') });
  if (!parsed.success) return { ok: false, errors: fieldErrors(parsed.error) };
  const { supabase, user } = await sessionUser();
  if (!user) return NO_SESSION;
  const { data: last } = await supabase
    .from('protocol_phases')
    .select('position')
    .eq('protocol_id', protocolId)
    .order('position', { ascending: false })
    .limit(1);
  const position = last && last.length > 0 ? (last[0]!.position as number) + 1 : 0;
  const { data, error } = await supabase
    .from('protocol_phases')
    .insert({ protocol_id: protocolId, name: parsed.data.name, weeks: parsed.data.weeks, position })
    .select('id')
    .single();
  if (error || !data) return error?.code === '42501' ? DENIED : FAILED;
  revalidate(protocolId);
  return { ok: true, id: data.id as string };
}

export async function updatePhase(phaseId: string, formData: FormData): Promise<ActionResult> {
  if (!UUID.test(phaseId)) return INVALID;
  const parsed = protocolPhaseInput.safeParse({ name: formData.get('name'), weeks: formData.get('weeks') });
  if (!parsed.success) return { ok: false, errors: fieldErrors(parsed.error) };
  const { supabase, user } = await sessionUser();
  if (!user) return NO_SESSION;
  const { data, error } = await supabase
    .from('protocol_phases')
    .update({ name: parsed.data.name, weeks: parsed.data.weeks })
    .eq('id', phaseId)
    .select('protocol_id');
  if (error) return FAILED;
  if (!data || data.length === 0) return DENIED;
  revalidate(data[0]!.protocol_id as string);
  return { ok: true };
}

/** Borra la fase y sus ejercicios. Las pautas que salieron de ella conservan el protocolo (no la fase). */
export async function deletePhase(phaseId: string): Promise<ActionResult> {
  if (!UUID.test(phaseId)) return INVALID;
  const { supabase, user } = await sessionUser();
  if (!user) return NO_SESSION;
  const { data, error } = await supabase.from('protocol_phases').delete().eq('id', phaseId).select('protocol_id');
  if (error) return FAILED;
  if (!data || data.length === 0) return DENIED;
  revalidate(data[0]!.protocol_id as string);
  return { ok: true };
}

/** `orderedIds`: ids de las fases del protocolo en el orden deseado. */
export async function reorderPhases(protocolId: string, orderedIds: string[]): Promise<ActionResult> {
  if (!UUID.test(protocolId) || orderedIds.length > 50 || !orderedIds.every((i) => UUID.test(i))) return INVALID;
  const { supabase, user } = await sessionUser();
  if (!user) return NO_SESSION;
  for (const [position, id] of orderedIds.entries()) {
    const { error } = await supabase.from('protocol_phases').update({ position }).eq('id', id).eq('protocol_id', protocolId);
    if (error) return FAILED;
  }
  revalidate(protocolId);
  return { ok: true };
}

// ---------- Ejercicios de una fase (misma forma que los de una pauta) ----------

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

async function protocolOfPhase(supabase: Awaited<ReturnType<typeof createClient>>, phaseId: string): Promise<string | null> {
  const { data } = await supabase.from('protocol_phases').select('protocol_id').eq('id', phaseId).maybeSingle();
  return (data?.protocol_id as string | undefined) ?? null;
}

export async function addProtocolItem(phaseId: string, input: unknown): Promise<ActionResult<{ id: string }>> {
  if (!UUID.test(phaseId)) return INVALID;
  const parsed = planItemInput.safeParse(input);
  if (!parsed.success) return { ok: false, errors: fieldErrors(parsed.error) };
  const { supabase, user } = await sessionUser();
  if (!user) return NO_SESSION;
  const { data: last } = await supabase
    .from('protocol_items')
    .select('position')
    .eq('phase_id', phaseId)
    .order('position', { ascending: false })
    .limit(1);
  const position = last && last.length > 0 ? (last[0]!.position as number) + 1 : 0;
  const { data, error } = await supabase
    .from('protocol_items')
    .insert({ phase_id: phaseId, exercise_id: parsed.data.exercise_id, position, ...itemColumns(parsed.data) })
    .select('id')
    .single();
  if (error || !data) return error?.code === '42501' ? DENIED : FAILED;
  revalidate((await protocolOfPhase(supabase, phaseId)) ?? undefined);
  return { ok: true, id: data.id as string };
}

export async function updateProtocolItem(itemId: string, input: unknown): Promise<ActionResult> {
  if (!UUID.test(itemId)) return INVALID;
  const parsed = planItemInput.safeParse(input);
  if (!parsed.success) return { ok: false, errors: fieldErrors(parsed.error) };
  const { supabase, user } = await sessionUser();
  if (!user) return NO_SESSION;
  const { data, error } = await supabase.from('protocol_items').update(itemColumns(parsed.data)).eq('id', itemId).select('phase_id');
  if (error) return FAILED;
  if (!data || data.length === 0) return DENIED;
  revalidate((await protocolOfPhase(supabase, data[0]!.phase_id as string)) ?? undefined);
  return { ok: true };
}

export async function removeProtocolItem(itemId: string): Promise<ActionResult> {
  if (!UUID.test(itemId)) return INVALID;
  const { supabase, user } = await sessionUser();
  if (!user) return NO_SESSION;
  const { data, error } = await supabase.from('protocol_items').delete().eq('id', itemId).select('phase_id');
  if (error) return FAILED;
  if (!data || data.length === 0) return DENIED;
  revalidate((await protocolOfPhase(supabase, data[0]!.phase_id as string)) ?? undefined);
  return { ok: true };
}

export async function reorderProtocolItems(phaseId: string, orderedIds: string[]): Promise<ActionResult> {
  if (!UUID.test(phaseId) || orderedIds.length > 200 || !orderedIds.every((i) => UUID.test(i))) return INVALID;
  const { supabase, user } = await sessionUser();
  if (!user) return NO_SESSION;
  for (const [position, id] of orderedIds.entries()) {
    const { error } = await supabase.from('protocol_items').update({ position }).eq('id', id).eq('phase_id', phaseId);
    if (error) return FAILED;
  }
  revalidate((await protocolOfPhase(supabase, phaseId)) ?? undefined);
  return { ok: true };
}
