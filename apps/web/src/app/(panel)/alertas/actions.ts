'use server';

import { patientAlerts } from '@app/shared';
import { revalidatePath } from 'next/cache';
import { loadClinicalData } from '@/lib/clinicalData';
import { todayISO } from '@/lib/dates';
import { requireRole } from '@/lib/requireRole';
import { createClient } from '@/lib/supabase/server';

export type ReviewResult = { ok: true } | { ok: false; error: string };
export type ReviewAction = 'contacto' | 'ajuste_pauta' | 'control' | 'sin_accion';
const ACTIONS: ReviewAction[] = ['contacto', 'ajuste_pauta', 'control', 'sin_accion'];

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ALERT_KEY = /^(dolor|dolor_alza|sin_registro|adherencia_baja):/;

/**
 * Marca una alerta como revisada, con qué se hizo y una nota opcional.
 * Revalida que la alerta exista hoy para ese paciente (no confía en el cliente).
 */
export async function markAlertReviewed(patientId: string, alertKey: string, action: ReviewAction, note: string | null): Promise<ReviewResult> {
  if (!UUID.test(patientId) || typeof alertKey !== 'string' || alertKey.length > 200 || !ALERT_KEY.test(alertKey)) {
    return { ok: false, error: 'Solicitud inválida.' };
  }
  if (!ACTIONS.includes(action)) return { ok: false, error: 'Elige qué hiciste.' };
  if (note !== null && (typeof note !== 'string' || note.length > 280)) return { ok: false, error: 'La nota puede tener hasta 280 caracteres.' };
  const supabase = await createClient();
  let userId: string;
  try {
    ({ userId } = await requireRole(supabase, ['kinesiologo', 'coordinador', 'admin']));
  } catch {
    return { ok: false, error: 'No tienes permiso para esta acción.' };
  }

  const { data: patient } = await supabase.from('patients').select('id, active, pain_alert_min').eq('id', patientId).maybeSingle();
  if (!patient) return { ok: false, error: 'No tienes permiso para esta acción.' };

  const today = todayISO();
  const { inputs } = await loadClinicalData(supabase, [{ id: patient.id as string, active: patient.active as boolean, pain_alert_min: (patient.pain_alert_min as number | null) ?? null }], today, {
    withReviews: false,
  });
  const exists = inputs.some((i) => patientAlerts(i, new Date(), today).some((a) => a.key === alertKey));
  if (!exists) return { ok: false, error: 'La alerta ya no está vigente.' };

  const { error } = await supabase.from('alert_reviews').insert({ patient_id: patientId, alert_key: alertKey, reviewed_by: userId, action, note: note || null });
  // 23505: ya estaba revisada (otra persona o doble clic): el resultado buscado ya se cumple.
  if (error && error.code !== '23505') {
    return { ok: false, error: error.code === '42501' ? 'No tienes permiso para esta acción.' : 'No se pudo guardar. Inténtalo de nuevo.' };
  }
  revalidatePath('/', 'layout');
  return { ok: true };
}
