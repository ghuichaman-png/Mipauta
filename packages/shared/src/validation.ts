import { z } from 'zod';
import { parseVideoLink } from './media';
import type { Weekday } from './types';

export const BODY_REGIONS = ['Rodilla', 'Hombro', 'Lumbar', 'Cervical', 'Cadera', 'Tobillo', 'Codo', 'Muñeca/Mano', 'Otro'] as const;

const optInt = (min: number, max: number) => z.number().int().min(min).max(max).nullish();

/** Ejercicios que el modo cámara (técnica en vivo) sabe seguir. */
export const CAMERA_KEYS = ['sentadilla', 'sentarsePararse', 'curl', 'abduccion'] as const;
export type CameraKey = (typeof CAMERA_KEYS)[number];
export const CAMERA_LABELS: Record<CameraKey, string> = {
  sentadilla: 'Sentadilla (de lado)',
  sentarsePararse: 'Sentarse y pararse de una silla (de lado)',
  curl: 'Curl de bíceps (de lado)',
  abduccion: 'Elevación lateral de hombro (de frente)',
};

/** Datos iniciales al crear un ejercicio desde un movimiento con cámara; la dosis la define el tratante. */
export const CAMERA_PRESETS: Record<CameraKey, { title: string; body_region: (typeof BODY_REGIONS)[number] }> = {
  sentadilla: { title: 'Sentadilla', body_region: 'Rodilla' },
  sentarsePararse: { title: 'Sentarse y pararse de una silla', body_region: 'Rodilla' },
  curl: { title: 'Curl de bíceps', body_region: 'Codo' },
  abduccion: { title: 'Elevación lateral de hombro', body_region: 'Hombro' },
};

export const exerciseInput = z
  .object({
    title: z.string().trim().min(3).max(80),
    description: z.string().trim().max(500).nullish(),
    body_region: z.enum(BODY_REGIONS),
    phase_label: z.string().trim().max(30).nullish(),
    default_sets: optInt(1, 50),
    default_reps: optInt(1, 50),
    hold_seconds: optInt(0, 300),
    execution_hint: z.string().trim().max(80).nullish(),
    instructions: z.array(z.string().trim().min(1).max(200)).max(10).nullish(),
    media_type: z.enum(['video_upload', 'video_link', 'image']),
    media_url: z.string().trim().nullish(),
    camera_key: z.enum(CAMERA_KEYS).nullish(),
  })
  .superRefine((v, ctx) => {
    if (v.media_type === 'video_link' && (!v.media_url || !parseVideoLink(v.media_url))) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['media_url'],
        message: 'Usa un link https de YouTube o Google Drive',
      });
    }
  });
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
