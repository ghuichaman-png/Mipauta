import type { CameraRules, DoseType, Role, Schedule } from '@app/shared';

/** Filas tal como las devuelve Supabase (sin tipos generados). */
export interface ExerciseRow {
  id: string;
  title: string;
  description: string | null;
  body_region: string | null;
  media_type: 'video_upload' | 'video_link' | 'image';
  media_url: string | null;
  storage_path: string | null;
  created_by: string;
  phase_label: string | null;
  default_sets: number | null;
  default_reps: number | null;
  hold_seconds: number | null;
  execution_hint: string | null;
  dose_type: DoseType;
  default_duration_seconds: number | null;
  /** Movimiento de la figura (null = sin figura). */
  camera_key: string | null;
  camera_check: boolean;
  /** null = valores de partida del movimiento. */
  camera_rules: CameraRules | null;
  ai_assisted: boolean;
  instructions: string[] | null;
  active: boolean;
}

export interface PatientRow {
  id: string;
  code: string;
  condition_label: string;
  owner_id: string;
  active: boolean;
  created_at: string;
  /** Desde qué EVA salta la alerta de dolor; null = 6. */
  pain_alert_min?: number | null;
}

export interface PlanRow {
  id: string;
  patient_id: string;
  start_date: string;
  end_date: string;
}

export interface PlanItemRow {
  id: string;
  plan_id: string;
  exercise_id: string;
  sets: number | null;
  reps: number | null;
  duration_seconds: number | null;
  hold_seconds: number | null;
  position: number;
  schedule: Schedule;
  notes: string | null;
  /** Vigencia del ítem dentro de su pauta (null = desde el inicio / hasta el fin). */
  active_from: string | null;
  active_until: string | null;
  /** Versión anterior que este ítem reemplazó (cambio de días o dosis). */
  replaces_id: string | null;
}

export interface Member {
  userId: string;
  role: Role;
  displayName: string;
}
