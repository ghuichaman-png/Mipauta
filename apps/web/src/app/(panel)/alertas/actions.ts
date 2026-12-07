'use server';

import { patientAlerts } from '@app/shared';
import { revalidatePath } from 'next/cache';
import { loadClinicalData } from '@/lib/clinicalData';
import { todayISO } from '@/lib/dates';
import { requireRole } from '@/lib/requireRole';
import { createClient } from '@/lib/supabase/server';

export type ReviewResult = { ok: true } | { ok: false; error: string };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ALERT_KEY = /^(dolor|sin_registro):/;

/** Marca una alerta como revisada. Revalida que la alerta exista hoy para ese paciente (no confía en el cliente). */
export async function markAlertReviewed(patientId: string, alertKey: string): Promise<ReviewResult> {
  if (!UUID.test(patientId) || typeof alertKey !== 'string' || alertKey.length > 200 || !ALERT_KEY.test(alertKey)) {
    return { ok: false, error: 'Solicitud inválida.' };
  }
  const supabase = await createClient();
  let userId: string;
  try {
    ({ userId } = await requireRole(supabase, ['kinesiologo', 'coordinador', 'admin']));
  } catch {
    return { ok: false, error: 'No tienes permiso para esta acción.' };
  }

  const { data: patient } = await supabase.from('patients').select('id, active').eq('id', patientId).maybeSingle();
  if (!patient) return { ok: false, error: 'No tienes permiso para esta acción.' };

  const today = todayISO();
  const { inputs } = await loadClinicalData(supabase, [{ id: patient.id as string, active: patient.active as boolean }], today, {
    withReviews: false,
  });
  const exists = inputs.some((i) => patientAlerts(i, new Date(), today).some((a) => a.key === alertKey));
  if (!exists) return { ok: false, error: 'La alerta ya no está vigente.' };

  const { error } = await supabase.from('alert_reviews').insert({ patient_id: patientId, alert_key: alertKey, reviewed_by: userId });
  // 23505: ya estaba revisada (otra persona o doble clic): el resultado buscado ya se cumple.
  if (error && error.code !== '23505') {
    return { ok: false, error: error.code === '42501' ? 'No tienes permiso para esta acción.' : 'No se pudo guardar. Inténtalo de nuevo.' };
  }
  revalidatePath('/', 'layout');
  return { ok: true };
}
