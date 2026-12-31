import type { ClinicalAlert, PatientClinicalInput } from '@app/shared';
import type { SupabaseClient } from '@supabase/supabase-js';
import { splitAlerts } from './alerts';
import { loadClinicalData } from './clinicalData';

export interface AlertPatient {
  id: string;
  code: string;
  condition_label: string;
  active: boolean;
  pain_alert_min: number | null;
}

export interface AlertData {
  patients: Map<string, AlertPatient>;
  inputs: PatientClinicalInput[];
  treatmentStart: Map<string, string>;
  open: ClinicalAlert[];
  reviewed: ClinicalAlert[];
}

/** Alertas de todos los pacientes que el usuario puede ver (RLS). Solo para roles con acceso a /alertas. */
export async function loadAlertData(supabase: SupabaseClient, now: Date, today: string): Promise<AlertData> {
  const { data } = await supabase.from('patients').select('id, code, condition_label, active, pain_alert_min');
  const list = (data ?? []) as AlertPatient[];
  const { inputs, reviewed, treatmentStart } = await loadClinicalData(supabase, list, today);
  const split = splitAlerts(inputs, reviewed, now, today);
  return { patients: new Map(list.map((p) => [p.id, p])), inputs, treatmentStart, open: split.open, reviewed: split.reviewed };
}
