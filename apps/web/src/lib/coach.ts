'use client';

import type { CameraKey, CameraRules, MeasureKey } from '@app/shared';
import { useEffect, useState } from 'react';

/** Movimiento tal como lo define coach.js: la plantilla, ya combinada con las reglas del tratante. */
export interface CoachExercise extends Omit<CameraRules, 'tempo'> {
  nombre: string;
  vista: string;
  principal: MeasureKey;
  ida: 'excentrica' | 'concentrica';
  tempo: { ida: number; vuelta: number; pausa?: number };
}
export type Point = { x: number; y: number };
export type Pose = Record<string, Point>;
export type Landmark = Point & { visibility?: number };
/** Puntos del cuerpo en un cuadro del video; null si no se ve a nadie. */
export type VideoFrame = { t: number; lms: Landmark[] | null };
export type AngleSample = { t: number; a: number };
export interface RepFrame {
  g: number;
  palabra: string;
  detalle: string;
  rep: number;
  fase: 'reposo' | 'ida' | 'pausa' | 'vuelta';
}

/** Lo que el panel usa de /tecnica/coach.js, el mismo archivo que corre en el celular del paciente. */
export interface Coach {
  EXERCISES: Record<CameraKey, CoachExercise>;
  MEASURE_LABEL: Record<MeasureKey, string>;
  BONES: [string, string][];
  JOINTS: string[];
  LOOP_REST: number;
  guideFigure(ex: CoachExercise, g: number, ambos?: boolean): Pose & { otro?: Pose };
  repLoop(ex: CoachExercise, t: number): RepFrame;
  poseAngle(pose: Pose, ex: CoachExercise): number;
  mainJoints(ex: CoachExercise): [string, string, string];
  videoAngles(frames: VideoFrame[], ex: CoachExercise, w: number, h: number): { samples: AngleSample[]; seen: number };
  measureReps(samples: AngleSample[], tpl: CoachExercise): { reposo: number; meta: number; tempo: { ida: number; vuelta: number; pausa: number }; reps: number } | null;
}

/** El hombro se mira de frente; los demás movimientos, de lado. */
export const isFrontal = (ex: CoachExercise) => ex.principal === 'abduccionHombro';

const COACH_URL = '/tecnica/coach.js';
let loading: Promise<Coach> | null = null;

/** Carga coach.js en el navegador, una vez por página. */
export function loadCoach(): Promise<Coach> {
  loading ??= (import(/* webpackIgnore: true */ COACH_URL) as Promise<Coach>).catch((e) => {
    loading = null;
    throw e;
  });
  return loading;
}

/** undefined mientras carga; null si no se pudo cargar. */
export function useCoach(): Coach | null | undefined {
  const [coach, setCoach] = useState<Coach | null | undefined>(undefined);
  useEffect(() => {
    let on = true;
    loadCoach().then(
      (c) => on && setCoach(c),
      () => on && setCoach(null),
    );
    return () => {
      on = false;
    };
  }, []);
  return coach;
}
