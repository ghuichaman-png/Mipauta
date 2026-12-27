'use server';

import { exerciseInput } from '@app/shared';
import { revalidatePath } from 'next/cache';
import { parseExerciseForm } from '@/lib/exerciseForm';
import { fieldErrors } from '@/lib/formErrors';
import { isOwnMediaPath } from '@/lib/storage';
import { createClient } from '@/lib/supabase/server';

export type ExerciseResult = { ok: true; id: string } | { ok: false; errors: Record<string, string> };

const NO_SESSION: ExerciseResult = { ok: false, errors: { _form: 'Tu sesión expiró. Vuelve a ingresar.' } };
const DENIED: ExerciseResult = { ok: false, errors: { _form: 'No tienes permiso para esta acción.' } };
const FAILED: ExerciseResult = { ok: false, errors: { _form: 'No se pudo guardar. Inténtalo de nuevo.' } };

export async function createExercise(formData: FormData): Promise<ExerciseResult> {
  const parsed = exerciseInput.safeParse(parseExerciseForm(formData));
  if (!parsed.success) return { ok: false, errors: fieldErrors(parsed.error) };

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NO_SESSION;

  const v = parsed.data;
  const { data, error } = await supabase
    .from('exercises')
    .insert({
      title: v.title,
      description: v.description ?? null,
      body_region: v.body_region,
      phase_label: v.phase_label ?? null,
      default_sets: v.default_sets ?? null,
      default_reps: v.default_reps ?? null,
      hold_seconds: v.hold_seconds ?? null,
      execution_hint: v.execution_hint ?? null,
      instructions: v.instructions ?? null,
      media_type: v.media_type,
      media_url: v.media_type === 'video_link' ? v.media_url : null,
      camera_key: v.camera_key ?? null,
      created_by: user.id,
    })
    .select('id')
    .single();
  if (error || !data) return error?.code === '42501' ? DENIED : FAILED;
  revalidatePath('/biblioteca');
  return { ok: true, id: data.id as string };
}

export async function updateExercise(id: string, formData: FormData): Promise<ExerciseResult> {
  const parsed = exerciseInput.safeParse(parseExerciseForm(formData));
  if (!parsed.success) return { ok: false, errors: fieldErrors(parsed.error) };

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NO_SESSION;

  const v = parsed.data;
  const patch: Record<string, unknown> = {
    title: v.title,
    description: v.description ?? null,
    body_region: v.body_region,
    phase_label: v.phase_label ?? null,
    default_sets: v.default_sets ?? null,
    default_reps: v.default_reps ?? null,
    hold_seconds: v.hold_seconds ?? null,
    execution_hint: v.execution_hint ?? null,
    instructions: v.instructions ?? null,
    media_type: v.media_type,
    media_url: v.media_type === 'video_link' ? v.media_url : null,
    camera_key: v.camera_key ?? null,
  };
  if (v.media_type === 'video_link') patch.storage_path = null;

  // RLS solo deja actualizar al creador, coordinador o admin: 0 filas = sin permiso.
  const { data, error } = await supabase.from('exercises').update(patch).eq('id', id).select('id');
  if (error) return FAILED;
  if (!data || data.length === 0) return DENIED;
  revalidatePath('/biblioteca');
  revalidatePath(`/biblioteca/${id}`);
  return { ok: true, id };
}

export async function setExerciseActive(id: string, active: boolean): Promise<ExerciseResult> {
  const supabase = await createClient();
  const { data, error } = await supabase.from('exercises').update({ active }).eq('id', id).select('id');
  if (error) return FAILED;
  if (!data || data.length === 0) return DENIED;
  revalidatePath('/biblioteca');
  revalidatePath(`/biblioteca/${id}`);
  return { ok: true, id };
}

/** Registra el archivo ya subido a Storage (el cliente sube directo; así no pasa por el servidor). */
export async function attachExerciseMedia(id: string, storagePath: string): Promise<ExerciseResult> {
  const supabase = await createClient();
  const { data: ex } = await supabase.from('exercises').select('media_type').eq('id', id).maybeSingle();
  if (!ex) return DENIED;
  if (ex.media_type === 'video_link' || !isOwnMediaPath(id, storagePath, ex.media_type)) {
    return { ok: false, errors: { _form: 'Archivo inválido para este ejercicio.' } };
  }
  const { data, error } = await supabase.from('exercises').update({ storage_path: storagePath }).eq('id', id).select('id');
  if (error) return FAILED;
  if (!data || data.length === 0) return DENIED;
  revalidatePath('/biblioteca');
  revalidatePath(`/biblioteca/${id}`);
  return { ok: true, id };
}
