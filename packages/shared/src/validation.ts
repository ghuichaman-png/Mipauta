import { z } from 'zod';
import { parseVideoLink } from './media';
import type { Weekday } from './types';

export const BODY_REGIONS = ['Rodilla', 'Hombro', 'Lumbar', 'Cervical', 'Cadera', 'Tobillo', 'Codo', 'Muñeca/Mano', 'Otro'] as const;

const optInt = (min: number, max: number) => z.number().int().min(min).max(max).nullish();

/** Ejercicios que el modo cámara (técnica en vivo) sabe seguir. */
export const CAMERA_KEYS = ['sentadilla', 'sentarsePararse', 'curl', 'abduccion'] as const;
export type CameraKey = (typeof CAMERA_KEYS)[number];
export const CAMERA_LABELS: Record<CameraKey, string> = {
  sentadilla: 'Sentadilla (de perfil)',
  sentarsePararse: 'Sentarse y pararse de una silla (de perfil)',
  curl: 'Curl de bíceps (de perfil)',
  abduccion: 'Elevación lateral de hombro (de frente)',
};

/** Datos iniciales al crear un ejercicio desde un movimiento con cámara; la dosis la define el tratante. */
export const CAMERA_PRESETS: Record<CameraKey, { title: string; body_region: (typeof BODY_REGIONS)[number] }> = {
  sentadilla: { title: 'Sentadilla', body_region: 'Rodilla' },
  sentarsePararse: { title: 'Sentarse y pararse de una silla', body_region: 'Rodilla' },
  curl: { title: 'Curl de bíceps', body_region: 'Codo' },
  abduccion: { title: 'Elevación lateral de hombro', body_region: 'Hombro' },
};

/** Tipos de dosis: repeticiones, segundos en movimiento o segundos sosteniendo una posición. */
export const DOSE_TYPES = ['reps', 'tiempo', 'sostener'] as const;
export type DoseType = (typeof DOSE_TYPES)[number];
export const DOSE_LABELS: Record<DoseType, string> = { reps: 'Repeticiones', tiempo: 'Por tiempo', sostener: 'Sostener' };

/** Medidas que la cámara sabe tomar (las claves de MEASURES en apps/web/public/tecnica/coach.js). */
export const MEASURE_KEYS = ['rodilla', 'cadera', 'codo', 'abduccionHombro', 'tronco', 'brazo'] as const;
export type MeasureKey = (typeof MEASURE_KEYS)[number];
export const LIMIT_KINDS = ['max', 'min', 'maxCambio'] as const;
export type LimitKind = (typeof LIMIT_KINDS)[number];

const degrees = z.number().min(0).max(180);

/**
 * Reglas del tratante para la figura y la cámara, en el formato de EXERCISES de coach.js.
 * coach.js valida lo mismo en el celular (`parseRules`): si cambia un límite aquí, cambia allá.
 */
export const cameraRules = z
  .object({
    reposo: z.number().int().min(0).max(180),
    meta: z.number().int().min(0).max(180),
    tempo: z.object({
      ida: z.number().min(0.3).max(10),
      vuelta: z.number().min(0.3).max(10),
      pausa: z.number().min(0).max(10).default(0),
    }),
    troncoTibia: z.number().min(0).max(3).optional(),
    limites: z
      .array(
        z
          .object({
            medida: z.enum(MEASURE_KEYS),
            max: degrees.optional(),
            min: degrees.optional(),
            maxCambio: degrees.optional(),
            aviso: z.string().trim().min(1).max(24),
            detalle: z.string().trim().max(80),
          })
          .refine((l) => LIMIT_KINDS.filter((k) => l[k] !== undefined).length === 1, 'Cada aviso lleva una sola regla'),
      )
      .max(4),
    msgRango: z.string().trim().max(40),
  })
  .refine((r) => Math.abs(r.meta - r.reposo) >= 15, {
    path: ['meta'],
    message: 'El inicio y la meta deben separarse al menos 15°',
  });
export type CameraRules = z.infer<typeof cameraRules>;

export const exerciseInput = z
  .object({
    title: z.string().trim().min(3).max(80),
    description: z.string().trim().max(500).nullish(),
    body_region: z.enum(BODY_REGIONS),
    phase_label: z.string().trim().max(30).nullish(),
    default_sets: optInt(1, 50),
    default_reps: optInt(1, 50),
    dose_type: z.enum(DOSE_TYPES).default('reps'),
    /** Segundos por serie, solo con dosis por tiempo. */
    default_duration_seconds: optInt(5, 3600),
    /** Con repeticiones, la pausa de cada una; con "sostener", lo que se sostiene. */
    hold_seconds: optInt(0, 300),
    execution_hint: z.string().trim().max(80).nullish(),
    instructions: z.array(z.string().trim().min(1).max(200)).max(10).nullish(),
    media_type: z.enum(['video_upload', 'video_link', 'image']),
    media_url: z.string().trim().nullish(),
    /** Movimiento de la figura; vacío = sin figura. */
    camera_key: z.enum(CAMERA_KEYS).nullish(),
    camera_check: z.boolean().default(false),
    camera_rules: cameraRules.nullish(),
    ai_assisted: z.boolean().default(false),
  })
  .superRefine((v, ctx) => {
    if (v.media_type === 'video_link' && (!v.media_url || !parseVideoLink(v.media_url))) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['media_url'],
        message: 'Usa un link https de YouTube o Google Drive',
      });
    }
    const issue = (path: string, message: string) => ctx.addIssue({ code: z.ZodIssueCode.custom, path: [path], message });
    if (v.dose_type === 'tiempo' && v.default_duration_seconds == null) issue('default_duration_seconds', 'Escribe los segundos por serie');
    if (v.dose_type === 'sostener' && !v.hold_seconds) issue('hold_seconds', 'Escribe los segundos que sostiene (1 a 300)');
    if (v.camera_key && v.dose_type !== 'reps') issue('camera_key', 'La figura y la cámara solo van con repeticiones');
    if (v.camera_check && !v.camera_key) issue('camera_check', 'La revisión con cámara necesita la figura');
  })
  // Solo quedan los números del tipo elegido, y no hay reglas sin figura.
  .transform((v) => ({
    ...v,
    default_reps: v.dose_type === 'reps' ? v.default_reps : null,
    default_duration_seconds: v.dose_type === 'tiempo' ? v.default_duration_seconds : null,
    hold_seconds: v.dose_type === 'tiempo' ? null : v.hold_seconds,
    camera_rules: v.camera_key ? v.camera_rules : null,
  }));
export type ExerciseInput = z.infer<typeof exerciseInput>;

const RUT = /\d{1,2}\.?\d{3}\.?\d{3}-[\dkK]/;
const EMAIL = /[^\s@]+@[^\s@]+/;
const LONG_DIGITS = /\d{8,}/;

export const patientInput = z.object({
  condition_label: z
    .string()
    .trim()
    .min(3)
    .max(60)
    .refine((s) => !RUT.test(s) && !EMAIL.test(s) && !LONG_DIGITS.test(s), {
      message: 'No escribas RUT, correo, teléfono ni nombres: solo la zona o lesión',
    }),
});
export type PatientInput = z.infer<typeof patientInput>;

const isoDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine((s) => {
    const [y, m, d] = s.split('-').map(Number) as [number, number, number];
    const dt = new Date(Date.UTC(y, m - 1, d));
    return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
  }, 'Fecha inválida');

export const planInput = z
  .object({ start_date: isoDate, end_date: isoDate })
  .superRefine((v, ctx) => {
    const days = (Date.parse(v.end_date) - Date.parse(v.start_date)) / 86_400_000;
    if (days < 0) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['end_date'], message: 'El término debe ser posterior al inicio' });
    } else if (days > 365) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['end_date'], message: 'La pauta no puede durar más de 365 días' });
    }
  });
export type PlanInput = z.infer<typeof planInput>;

const weekday = z.number().int().min(0).max(6).transform((n) => n as Weekday);

export const planItemInput = z.object({
  exercise_id: z.string().uuid(),
  sets: optInt(1, 50),
  reps: optInt(1, 50),
  duration_seconds: optInt(0, 3600),
  hold_seconds: optInt(0, 3600),
  schedule: z.object({
    kind: z.literal('weekdays'),
    days: z.array(weekday).min(1).max(7),
  }),
  notes: z.string().trim().max(200).nullish(),
});
export type PlanItemInput = z.infer<typeof planItemInput>;

/** Protocolo del servicio (ej. "Rodilla post LCA"). */
export const protocolInput = z.object({
  name: z.string().trim().min(3, 'Mínimo 3 caracteres').max(80, 'Máximo 80 caracteres'),
  description: z.string().trim().max(500, 'Máximo 500 caracteres').nullish(),
});
export type ProtocolInput = z.infer<typeof protocolInput>;

/** Fase de un protocolo: nombre y duración sugerida en semanas. */
export const protocolPhaseInput = z.object({
  name: z.string().trim().min(1, 'Escribe un nombre').max(60, 'Máximo 60 caracteres'),
  weeks: z.coerce.number().int('Semanas enteras').min(1, 'Mínimo 1 semana').max(52, 'Máximo 52 semanas'),
});
export type ProtocolPhaseInput = z.infer<typeof protocolPhaseInput>;

/** Siguiente pauta del paciente: fechas, fase de protocolo de la que sale (opcional) y sus ejercicios. */
export const nextPlanInput = z.object({
  start_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  end_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  protocol_phase_id: z.string().uuid().nullish(),
  items: z.array(planItemInput).min(1, 'Deja al menos un ejercicio').max(30, 'Máximo 30 ejercicios'),
});
export type NextPlanInput = z.infer<typeof nextPlanInput>;
