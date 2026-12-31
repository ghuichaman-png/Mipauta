'use server';

import { nextPlanInput, patientInput, planInput, planItemInput } from '@app/shared';
import { revalidatePath } from 'next/cache';
import { addDaysISO, todayISO } from '@/lib/dates';
import { generateDeviceToken } from '@/lib/deviceToken';
import { fieldErrors } from '@/lib/formErrors';
import { checkNextPhase, checkPlanDates, decideEdit, decideRemove, type ItemState, type NextPhasePlan } from '@/lib/planChanges';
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

/** Desde qué EVA salta la alerta de dolor de este paciente (3 a 10). null vuelve al valor del servicio (6). */
export async function setPainThreshold(patientId: string, value: number | null): Promise<ActionResult> {
  if (!UUID.test(patientId)) return INVALID;
  if (value !== null && (!Number.isInteger(value) || value < 3 || value > 10)) {
    return { ok: false, errors: { _form: 'Elige un valor entre 3 y 10.' } };
  }
  const { supabase, user } = await sessionUser();
  if (!user) return NO_SESSION;
  const { data, error } = await supabase.from('patients').update({ pain_alert_min: value }).eq('id', patientId).select('id');
  if (error) return FAILED;
  if (!data || data.length === 0) return DENIED;
  revalidatePath(`/pacientes/${patientId}`);
  revalidatePath('/alertas');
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

type Supa = Awaited<ReturnType<typeof createClient>>;

const ITEM_COLUMNS = 'id, plan_id, exercise_id, position, sets, reps, duration_seconds, hold_seconds, schedule, notes, active_from, active_until';

interface LoadedItem {
  row: {
    id: string;
    plan_id: string;
    exercise_id: string;
    position: number;
    sets: number | null;
    reps: number | null;
    duration_seconds: number | null;
    hold_seconds: number | null;
    schedule: { kind: 'weekdays'; days: number[] };
    notes: string | null;
    active_until: string | null;
  };
  state: ItemState;
}

/** Ítem + su pauta + si el paciente ya lo registró (RLS: solo quien puede ver al paciente). */
async function loadItem(supabase: Supa, itemId: string, today: string): Promise<LoadedItem | null> {
  const { data: item } = await supabase.from('plan_items').select(ITEM_COLUMNS).eq('id', itemId).maybeSingle();
  if (!item) return null;
  const { data: plan } = await supabase.from('plans').select('start_date, end_date').eq('id', item.plan_id).maybeSingle();
  if (!plan) return null;
  const { data: comps } = await supabase.from('completions').select('session_date').eq('plan_item_id', itemId);
  const dates = (comps ?? []).map((c) => c.session_date as string);
  return {
    row: item as LoadedItem['row'],
    state: {
      planStart: plan.start_date as string,
      planEnd: plan.end_date as string,
      activeFrom: (item.active_from as string | null) ?? null,
      activeUntil: (item.active_until as string | null) ?? null,
      hasCompletions: dates.length > 0,
      hasCompletionToday: dates.includes(today),
    },
  };
}

const sameDays = (a: number[], b: number[]) => a.length === b.length && [...a].sort().join() === [...b].sort().join();

export async function addPlanItem(planId: string, input: unknown): Promise<ActionResult<{ id: string }>> {
  if (!UUID.test(planId)) return INVALID;
  const parsed = planItemInput.safeParse(input);
  if (!parsed.success) return { ok: false, errors: fieldErrors(parsed.error) };
  const { supabase, user } = await sessionUser();
  if (!user) return NO_SESSION;

  const today = todayISO();
  const { data: plan } = await supabase.from('plans').select('start_date, end_date').eq('id', planId).maybeSingle();
  if (!plan) return DENIED;
  if ((plan.end_date as string) < today) return { ok: false, errors: { _form: 'Esta pauta ya terminó; su historia no se cambia.' } };

  const { data: last } = await supabase
    .from('plan_items')
    .select('position')
    .eq('plan_id', planId)
    .order('position', { ascending: false })
    .limit(1);
  const position = last && last.length > 0 ? (last[0]!.position as number) + 1 : 0;

  // En una pauta ya empezada, el ejercicio nuevo vale desde hoy: los días anteriores no cuentan como omitidos.
  const activeFrom = (plan.start_date as string) < today ? today : null;
  const { data, error } = await supabase
    .from('plan_items')
    .insert({ plan_id: planId, exercise_id: parsed.data.exercise_id, position, active_from: activeFrom, ...itemColumns(parsed.data) })
    .select('id')
    .single();
  if (error || !data) return error?.code === '42501' ? DENIED : FAILED;
  revalidatePath('/pacientes/[id]', 'page');
  return { ok: true, id: data.id as string };
}

/**
 * Cambia días, dosis o notas. Si el ejercicio ya tiene historia (días pasados o registros), el cambio
 * crea una versión nueva desde hoy (o mañana) y cierra la anterior: lo ya registrado no se reescribe.
 */
export async function updatePlanItem(itemId: string, input: unknown): Promise<ActionResult> {
  if (!UUID.test(itemId)) return INVALID;
  const parsed = planItemInput.safeParse(input);
  if (!parsed.success) return { ok: false, errors: fieldErrors(parsed.error) };
  const { supabase, user } = await sessionUser();
  if (!user) return NO_SESSION;

  const today = todayISO();
  const loaded = await loadItem(supabase, itemId, today);
  if (!loaded) return DENIED;
  const { row, state } = loaded;
  const next = itemColumns(parsed.data);
  const changed =
    !sameDays(row.schedule.days, next.schedule.days) ||
    row.sets !== next.sets ||
    row.reps !== next.reps ||
    row.duration_seconds !== next.duration_seconds ||
    row.hold_seconds !== next.hold_seconds;
  const decision = decideEdit(state, today, changed);
  if (decision.kind === 'blocked') return { ok: false, errors: { _form: decision.reason } };

  if (decision.kind === 'in_place') {
    const { data, error } = await supabase.from('plan_items').update(next).eq('id', itemId).select('id');
    if (error) return FAILED;
    if (!data || data.length === 0) return DENIED;
  } else {
    const { data: created, error } = await supabase
      .from('plan_items')
      .insert({
        plan_id: row.plan_id,
        exercise_id: row.exercise_id,
        position: row.position,
        active_from: decision.from,
        active_until: row.active_until,
        replaces_id: row.id,
        ...next,
      })
      .select('id')
      .single();
    if (error || !created) return error?.code === '42501' ? DENIED : FAILED;
    const { data: closedRows, error: closeError } = await supabase
      .from('plan_items')
      .update({ active_until: addDaysISO(decision.from, -1) })
      .eq('id', itemId)
      .select('id');
    if (closeError || !closedRows || closedRows.length === 0) {
      // Sin cerrar la anterior quedarían dos versiones vigentes: se deshace la nueva.
      await supabase.from('plan_items').delete().eq('id', created.id as string);
      return FAILED;
    }
  }
  revalidatePath('/pacientes/[id]', 'page');
  return { ok: true };
}

/** Quita un ejercicio: si tiene historia, lo termina (ayer, u hoy si ya lo registró hoy); si no, lo borra. */
export async function removePlanItem(itemId: string): Promise<ActionResult> {
  if (!UUID.test(itemId)) return INVALID;
  const { supabase, user } = await sessionUser();
  if (!user) return NO_SESSION;

  const today = todayISO();
  const loaded = await loadItem(supabase, itemId, today);
  if (!loaded) return DENIED;
  const decision = decideRemove(loaded.state, today);
  if (decision.kind === 'blocked') return { ok: false, errors: { _form: decision.reason } };

  const query =
    decision.kind === 'delete'
      ? supabase.from('plan_items').delete().eq('id', itemId).select('id')
      : supabase.from('plan_items').update({ active_until: decision.until }).eq('id', itemId).select('id');
  const { data, error } = await query;
  if (error) return FAILED;
  if (!data || data.length === 0) return DENIED;
  revalidatePath('/pacientes/[id]', 'page');
  return { ok: true };
}

/** Alarga, acorta o termina una pauta sin cambiar las semanas ya vividas. */
export async function updatePlanDates(planId: string, formData: FormData): Promise<ActionResult> {
  if (!UUID.test(planId)) return INVALID;
  const parsed = planInput.safeParse({ start_date: formData.get('start_date'), end_date: formData.get('end_date') });
  if (!parsed.success) return { ok: false, errors: fieldErrors(parsed.error) };
  const { supabase, user } = await sessionUser();
  if (!user) return NO_SESSION;

  const today = todayISO();
  const { data: plan } = await supabase.from('plans').select('id, patient_id, start_date, end_date').eq('id', planId).maybeSingle();
  if (!plan) return DENIED;
  const [{ data: others }, { data: items }] = await Promise.all([
    supabase.from('plans').select('start_date, end_date').eq('patient_id', plan.patient_id).neq('id', planId),
    supabase.from('plan_items').select('id').eq('plan_id', planId),
  ]);
  const itemIds = (items ?? []).map((i) => i.id as string);
  const { data: lastComp } = itemIds.length
    ? await supabase.from('completions').select('session_date').in('plan_item_id', itemIds).order('session_date', { ascending: false }).limit(1)
    : { data: [] };

  const errors = checkPlanDates(
    {
      plan: { id: planId, start: plan.start_date as string, end: plan.end_date as string },
      start: parsed.data.start_date,
      end: parsed.data.end_date,
      lastCompletion: (lastComp?.[0]?.session_date as string | undefined) ?? null,
      others: (others ?? []).map((o) => ({ start: o.start_date as string, end: o.end_date as string })),
    },
    today,
  );
  if (Object.keys(errors).length > 0) return { ok: false, errors };

  const { data, error } = await supabase
    .from('plans')
    .update({ start_date: parsed.data.start_date, end_date: parsed.data.end_date })
    .eq('id', planId)
    .select('id');
  if (error) return FAILED;
  if (!data || data.length === 0) return DENIED;
  await dropNeverValid(supabase, planId, parsed.data.end_date);
  revalidatePath(`/pacientes/${plan.patient_id as string}`);
  return { ok: true };
}

/**
 * Al acortar una pauta, las versiones que iban a empezar después del nuevo término nunca rigieron:
 * se borran (no pueden tener registros, porque el celular solo registra dentro de la vigencia).
 */
async function dropNeverValid(supabase: Supa, planId: string, end: string) {
  await supabase.from('plan_items').delete().eq('plan_id', planId).gt('active_from', end);
}

/** Pautas del paciente con su último registro, para decidir dónde cabe la siguiente. */
async function plansWithLastCompletion(supabase: Supa, patientId: string): Promise<NextPhasePlan[]> {
  const { data: plans } = await supabase.from('plans').select('id, start_date, end_date').eq('patient_id', patientId);
  const list = plans ?? [];
  const { data: items } = list.length ? await supabase.from('plan_items').select('id, plan_id').in('plan_id', list.map((p) => p.id)) : { data: [] };
  const planOfItem = new Map((items ?? []).map((i) => [i.id as string, i.plan_id as string]));
  const { data: comps } = planOfItem.size
    ? await supabase.from('completions').select('plan_item_id, session_date').in('plan_item_id', [...planOfItem.keys()])
    : { data: [] };
  const last = new Map<string, string>();
  for (const c of comps ?? []) {
    const pid = planOfItem.get(c.plan_item_id as string);
    if (pid && (!last.has(pid) || (c.session_date as string) > last.get(pid)!)) last.set(pid, c.session_date as string);
  }
  return list.map((p) => ({ id: p.id as string, start: p.start_date as string, end: p.end_date as string, lastCompletion: last.get(p.id as string) ?? null }));
}

/**
 * Siguiente pauta (fase): copia de la actual o desde una fase de protocolo, con las dosis ya ajustadas.
 * Si empieza dentro de la pauta vigente, esa termina el día antes; lo ya registrado no cambia.
 */
export async function createNextPlan(patientId: string, input: unknown): Promise<ActionResult<{ id: string }>> {
  if (!UUID.test(patientId)) return INVALID;
  const parsed = nextPlanInput.safeParse(input);
  if (!parsed.success) return { ok: false, errors: fieldErrors(parsed.error) };
  const { supabase, user } = await sessionUser();
  if (!user) return NO_SESSION;

  const { data: patient } = await supabase.from('patients').select('id, active').eq('id', patientId).maybeSingle();
  if (!patient) return DENIED;
  if (!patient.active) return { ok: false, errors: { _form: 'El paciente está dado de alta.' } };

  const today = todayISO();
  const v = parsed.data;
  const plans = await plansWithLastCompletion(supabase, patientId);
  const check = checkNextPhase(plans, v.start_date, v.end_date, today);
  if (!check.ok) return { ok: false, errors: check.errors };

  let protocolId: string | null = null;
  if (v.protocol_phase_id) {
    const { data: phase } = await supabase.from('protocol_phases').select('protocol_id').eq('id', v.protocol_phase_id).maybeSingle();
    if (!phase) return { ok: false, errors: { _form: 'Esa fase de protocolo ya no existe.' } };
    protocolId = phase.protocol_id as string;
  }

  const { data: created, error } = await supabase
    .from('plans')
    .insert({ patient_id: patientId, start_date: v.start_date, end_date: v.end_date, protocol_id: protocolId, protocol_phase_id: v.protocol_phase_id ?? null })
    .select('id')
    .single();
  if (error || !created) return error?.code === '42501' ? DENIED : FAILED;
  const newId = created.id as string;

  const rows = v.items.map((item, position) => ({ plan_id: newId, exercise_id: item.exercise_id, position, ...itemColumns(item) }));
  const { error: itemsError } = await supabase.from('plan_items').insert(rows);
  if (itemsError) {
    await supabase.from('plans').delete().eq('id', newId);
    return FAILED;
  }

  if (check.shorten) {
    const { data: shortened, error: shortenError } = await supabase
      .from('plans')
      .update({ end_date: check.shorten.newEnd })
      .eq('id', check.shorten.planId)
      .select('id');
    if (shortenError || !shortened || shortened.length === 0) {
      // Sin acortar la vigente quedarían dos pautas encimadas: se deshace la nueva.
      await supabase.from('plans').delete().eq('id', newId);
      return FAILED;
    }
    await dropNeverValid(supabase, check.shorten.planId, check.shorten.newEnd);
  }

  revalidatePath(`/pacientes/${patientId}`);
  return { ok: true, id: newId };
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

  return { ok: true, qrPayload: `mipauta://vincular?t=${token}`, expiresAt };
}
