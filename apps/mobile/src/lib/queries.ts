import type { CameraKey, CameraRules, Completion, DoseType, PlanItem, Sensation } from '@app/shared';
import { addDays, todayCL } from './dates';
import { ensureSession } from './device';
import { supabase } from './supabase';

export type ExerciseRow = {
  id: string;
  title: string;
  description: string | null;
  body_region: string | null;
  media_type: 'video_upload' | 'video_link' | 'image';
  media_url: string | null;
  storage_path: string | null;
  execution_hint: string | null;
  instructions: string[] | null;
  dose_type: DoseType;
  /** Movimiento de la figura; null = sin figura. */
  camera_key: CameraKey | null;
  /** Además de la figura, se puede revisar con la cámara. */
  camera_check: boolean;
  /** Reglas del tratante; null = valores de partida del movimiento. */
  camera_rules: CameraRules | null;
};

export type ItemRow = PlanItem & {
  plan_id: string;
  exercise_id: string;
  sets: number | null;
  reps: number | null;
  duration_seconds: number | null;
  hold_seconds: number | null;
  notes: string | null;
  position: number;
  /** Versión anterior que este ítem reemplazó (cambio de días o dosis desde el panel). */
  replaces_id?: string | null;
  exercise: ExerciseRow;
};

export type CompletionRow = {
  plan_item_id: string;
  session_date: string;
  status: 'hecho' | 'no_pude';
  pain: number | null;
  sensations: Sensation[] | null;
  note: string | null;
  camera_metrics?: CameraMetrics | null;
};

/** Cifras de las series hechas con el modo cámara en un registro diario (sin video ni imágenes). */
export type CameraSeries = {
  fecha: string;
  ejercicio: CameraKey;
  lado: 'izq' | 'der';
  resumen: { reps: number; scoreProm: number; idaProm: number; vueltaProm: number; perdidaSerie: number; validas: number };
  reps: {
    n: number; score: number; rangoPct: number; angMin: number; angMax: number;
    ida: number; pausa: number; vuelta: number; velConc: number; perdidaVel: number; fallas: string[];
  }[];
};
export type CameraMetrics = { series: CameraSeries[] };

export type Snapshot = {
  today: string;
  conditionLabel: string;
  trainer: string | null;
  plan: { id: string; start_date: string; end_date: string };
  items: ItemRow[];
  completions: CompletionRow[];
};

export type LoadResult =
  | { kind: 'ok'; snapshot: Snapshot }
  | { kind: 'inactive' }
  | { kind: 'noPlan'; reason: 'ended' | 'notStarted' | 'none'; startDate?: string };

export function toShared(c: CompletionRow): Completion {
  return { planItemId: c.plan_item_id, date: c.session_date, status: c.status, pain: c.pain };
}

/** Carga todo lo del paciente del dispositivo. RLS limita cada consulta a su paciente activo. */
export async function loadSnapshot(): Promise<LoadResult> {
  if (!(await ensureSession())) throw new Error('sin sesión');
  const today = todayCL();

  const { data: patients, error: pErr } = await supabase.from('patients').select('id, condition_label').limit(1);
  if (pErr) throw pErr;
  const patient = patients?.[0];
  if (!patient) return { kind: 'inactive' }; // dispositivo reemplazado, desactivado o paciente dado de alta

  const [{ data: members }, { data: plans, error: plErr }] = await Promise.all([
    supabase.from('team_members').select('display_name').limit(1),
    supabase.from('plans').select('id, start_date, end_date').order('start_date', { ascending: false }),
  ]);
  if (plErr) throw plErr;

  const list = plans ?? [];
  const plan = list.find((p) => p.start_date <= today && today <= p.end_date);
  if (!plan) {
    if (list.length === 0) return { kind: 'noPlan', reason: 'none' };
    const upcoming = list.filter((p) => p.start_date > today).sort((a, b) => a.start_date.localeCompare(b.start_date))[0];
    if (upcoming) return { kind: 'noPlan', reason: 'notStarted', startDate: upcoming.start_date };
    return { kind: 'noPlan', reason: 'ended' };
  }

  const { data: items, error: iErr } = await supabase
    .from('plan_items')
    .select(
      'id, plan_id, exercise_id, sets, reps, duration_seconds, hold_seconds, schedule, notes, position, active_from, active_until, replaces_id, exercise:exercises(id, title, description, body_region, media_type, media_url, storage_path, execution_hint, instructions, dose_type, camera_key, camera_check, camera_rules)',
    )
    .eq('plan_id', plan.id)
    .order('position', { ascending: true });
  if (iErr) throw iErr;
  const itemRows = (items ?? []) as unknown as ItemRow[];

  let completions: CompletionRow[] = [];
  if (itemRows.length > 0) {
    const { data, error: cErr } = await supabase
      .from('completions')
      .select('plan_item_id, session_date, status, pain, sensations, note, camera_metrics')
      .in('plan_item_id', itemRows.map((i) => i.id))
      .gte('session_date', plan.start_date)
      .lte('session_date', plan.end_date);
    if (cErr) throw cErr;
    completions = (data ?? []) as CompletionRow[];
  }

  return {
    kind: 'ok',
    snapshot: {
      today,
      conditionLabel: patient.condition_label,
      trainer: members?.[0]?.display_name ?? null,
      plan,
      items: itemRows,
      completions,
    },
  };
}

export type SaveInput = {
  planItemId: string;
  sessionDate: string;
  status: 'hecho' | 'no_pude';
  pain: number | null;
  sensations: Sensation[];
  note: string;
  /** Solo se envía cuando cambia; si falta, el upsert no toca la columna. */
  cameraMetrics?: CameraMetrics;
};

/** Un registro por ítem y día: upsert por (plan_item_id, session_date). */
export async function saveCompletion(input: SaveInput): Promise<CompletionRow> {
  if (!(await ensureSession())) throw new Error('sin sesión');
  const row: CompletionRow = {
    plan_item_id: input.planItemId,
    session_date: input.sessionDate,
    status: input.status,
    pain: input.pain,
    sensations: input.sensations.length > 0 ? input.sensations : null,
    note: input.note.trim() ? input.note.trim().slice(0, 280) : null,
  };
  if (input.cameraMetrics) row.camera_metrics = input.cameraMetrics;
  const { error } = await supabase
    .from('completions')
    .upsert({ ...row, updated_at: new Date().toISOString() }, { onConflict: 'plan_item_id,session_date' });
  if (error) throw error;
  return row;
}

/** URL firmada de 1 hora para medios subidos (bucket privado). */
export async function signedMediaUrl(path: string): Promise<string | null> {
  const { data, error } = await supabase.storage.from('exercise-media').createSignedUrl(path, 3600);
  return error ? null : data.signedUrl;
}

/** Inicio de la ventana de 14 días para la adherencia. */
export function adherenceWindowStart(planStart: string, today: string): string {
  const from = addDays(today, -13);
  return from < planStart ? planStart : from;
}
