import { CAMERA_KEYS, cameraRules, type CameraKey } from '@app/shared';
import { describe, expect, it } from 'vitest';
// @ts-expect-error módulo del navegador, sin tipos
import * as coachJs from '../../public/tecnica/coach.js';
import type { AngleSample, Coach, CoachExercise, VideoFrame } from './coach';

const coach = coachJs as unknown as Coach & { LM: Record<string, [number, number]> };
const EX = coach.EXERCISES;

// Serie inventada a 15 cuadros/s, con partida y llegada suaves y un ruido fijo de ±1°.
interface Move { a0: number; a1: number; ida: number; pausa: number; vuelta: number; reps: number; quieto?: number }
function series({ a0, a1, ida, pausa, vuelta, reps, quieto = 1 }: Move): AngleSample[] {
  const ease = (u: number) => (1 - Math.cos(Math.PI * u)) / 2;
  const total = ida + pausa + vuelta + quieto, out: AngleSample[] = [];
  for (let i = 0; i < (quieto + total * reps) * 15; i++) {
    const t = i / 15, s = t < quieto ? 0 : (t - quieto) % total;
    const g = t < quieto ? 0 : s < ida ? ease(s / ida) : s < ida + pausa ? 1 : s < ida + pausa + vuelta ? 1 - ease((s - ida - pausa) / vuelta) : 0;
    out.push({ t, a: a0 + (a1 - a0) * g + Math.sin(i * 12.9898) });
  }
  return out;
}

describe('medir un video', () => {
  it('sentadilla: recorrido, ritmo y repeticiones', () => {
    const m = coach.measureReps(series({ a0: 172, a1: 92, ida: 3, pausa: 0, vuelta: 1.5, reps: 4 }), EX.sentadilla)!;
    expect(m.reps).toBe(4);
    expect(Math.abs(m.reposo - 172)).toBeLessThanOrEqual(3);
    expect(Math.abs(m.meta - 92)).toBeLessThanOrEqual(3);
    expect(m.tempo.pausa).toBe(0);
    expect(m.tempo.ida).toBeGreaterThan(m.tempo.vuelta);
    expect(m.tempo.ida % 0.5).toBe(0);
  });
  it('detecta la pausa sostenida en el extremo', () => {
    const m = coach.measureReps(series({ a0: 172, a1: 92, ida: 2, pausa: 2, vuelta: 2, reps: 3 }), EX.sentadilla)!;
    expect(m.tempo.pausa).toBeGreaterThanOrEqual(2);
    expect(m.tempo.pausa).toBeLessThanOrEqual(2.5);
  });
  it('mide un recorrido mucho más corto que el de la plantilla', () => {
    const m = coach.measureReps(series({ a0: 170, a1: 140, ida: 2, pausa: 0, vuelta: 2, reps: 3 }), EX.sentadilla)!;
    expect(m.reps).toBe(3);
    expect(Math.abs(m.meta - 140)).toBeLessThanOrEqual(3);
  });
  it('los movimientos que suben quedan al revés: inicio bajo y meta alta', () => {
    const m = coach.measureReps(series({ a0: 15, a1: 88, ida: 1.5, pausa: 0, vuelta: 2, reps: 3 }), EX.abduccion)!;
    expect(m.reposo).toBeLessThan(m.meta);
  });
  it('quien repite el video a su mismo ritmo cumple el recorrido y, salvo una repetición justa por el redondeo, el ritmo', () => {
    const s = series({ a0: 172, a1: 92, ida: 2.5, pausa: 0, vuelta: 1.5, reps: 4 });
    const m = coach.measureReps(s, EX.sentadilla)!;
    const tracker = new coachJs.RepTracker({ ...EX.sentadilla, ...m, limites: [] });
    for (const { t, a } of s) tracker.feed(t, { rodilla: a });
    expect(tracker.reps.length).toBe(4);
    const fallas = tracker.reps.flatMap((r: { fallas: { tipo: string }[] }) => r.fallas.map((f) => f.tipo));
    expect(fallas).not.toContain('rango');
    expect(fallas.length).toBeLessThanOrEqual(1);
  });
  it('no mide con una sola repetición, sin movimiento o sin datos', () => {
    expect(coach.measureReps(series({ a0: 172, a1: 92, ida: 2, pausa: 0, vuelta: 2, reps: 1 }), EX.sentadilla)).toBeNull();
    expect(coach.measureReps(series({ a0: 172, a1: 168, ida: 2, pausa: 0, vuelta: 2, reps: 4 }), EX.sentadilla)).toBeNull();
    expect(coach.measureReps([], EX.sentadilla)).toBeNull();
  });

  it('no mide cuando las repeticiones no se parecen entre sí', () => {
    const parts: Move[] = [
      { a0: 170, a1: 70, ida: 0.5, pausa: 0, vuelta: 0.5, reps: 1 },
      { a0: 160, a1: 40, ida: 5, pausa: 0, vuelta: 1, reps: 1 },
      { a0: 158, a1: 100, ida: 0.6, pausa: 0.5, vuelta: 1, reps: 1 },
      { a0: 170, a1: 85, ida: 2, pausa: 2, vuelta: 0.6, reps: 1 },
    ];
    let t0 = 0;
    const all = parts.flatMap((p) => {
      const s = series(p).map((x) => ({ t: x.t + t0, a: x.a }));
      t0 = s.at(-1)!.t + 1 / 15;
      return s;
    });
    expect(coach.measureReps(all, EX.curl)).toBeNull();
  });

  // La propia figura hace de persona: cada movimiento, de los puntos del cuerpo a las reglas.
  const figureVideo = (k: CameraKey, seconds = 16, hide = (_i: number) => false): VideoFrame[] =>
    Array.from({ length: seconds * 15 }, (_, i) => {
      const t = i / 15;
      if (hide(i)) return { t, lms: null };
      const P = coach.guideFigure(EX[k], coach.repLoop(EX[k], t).g, true);
      const lms = Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.5, visibility: 0 }));
      for (const n of coach.JOINTS) coach.LM[n]!.forEach((idx, s) => {
        const q = (s && P.otro ? P.otro : P)[n]!;
        lms[idx] = { x: (q.x + 200) / 400, y: (q.y + 350) / 400, visibility: s ? 0.6 : 0.95 };
      });
      return { t, lms };
    });
  it.each(CAMERA_KEYS)('%s: de los puntos del cuerpo a reglas válidas', (k) => {
    const ex: CoachExercise = EX[k], v = coach.videoAngles(figureVideo(k), ex, 400, 400);
    expect(v.seen).toBe(1);
    const m = coach.measureReps(v.samples, ex)!;
    expect(m.reps).toBeGreaterThanOrEqual(3);
    expect(Math.abs(m.reposo - ex.reposo)).toBeLessThanOrEqual(4);
    expect(Math.abs(m.meta - ex.meta)).toBeLessThanOrEqual(4);
    const { reps: _, ...medido } = m;
    expect(cameraRules.safeParse({ limites: ex.limites, msgRango: ex.msgRango, ...medido }).success).toBe(true);
  });
  it('informa qué parte del video no se vio', () => {
    expect(coach.videoAngles(figureVideo('curl', 10, (i) => i % 2 === 0), EX.curl, 400, 400).seen).toBeCloseTo(0.5, 1);
    expect(coach.videoAngles([], EX.curl, 400, 400)).toMatchObject({ samples: [], seen: 0 });
  });
});
