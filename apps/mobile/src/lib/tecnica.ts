import { CAMERA_KEYS, encodeRules, type CameraKey } from '@app/shared';
import type { ExerciseRow } from './queries';

/** Página de la figura y la cámara, servida por el panel web. Corre todo en el celular: no se graba ni envía video. */
export const WEB_URL = (process.env.EXPO_PUBLIC_WEB_URL || 'https://mipauta.vercel.app').replace(/\/$/, '');

/** Movimiento de la figura, o null si el ejercicio no tiene (o es uno que esta versión de la app no conoce). */
export function figureKey(e: ExerciseRow): CameraKey | null {
  return CAMERA_KEYS.find((k) => k === e.camera_key) ?? null;
}

/** Dirección de la página con el movimiento y las reglas del tratante. */
export function tecnicaUrl(e: ExerciseRow, params: Record<string, string | number>): string {
  const q: Record<string, string | number> = { ...params, ejercicio: figureKey(e) ?? '' };
  if (e.camera_rules) q.reglas = encodeRules(e.camera_rules);
  return `${WEB_URL}/tecnica/index.html?${Object.entries(q).map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join('&')}`;
}

// Series hechas con la figura, a la espera de que la pantalla del ejercicio las sume a su contador.
const guided = new Map<string, number>();
export const addGuidedSeries = (itemId: string) => guided.set(itemId, (guided.get(itemId) ?? 0) + 1);
export function takeGuidedSeries(itemId: string): number {
  const n = guided.get(itemId) ?? 0;
  guided.delete(itemId);
  return n;
}
