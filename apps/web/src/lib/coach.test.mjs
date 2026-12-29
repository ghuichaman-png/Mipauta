import { describe, expect, it } from 'vitest';
import { Ema, EXERCISES, RepTracker, smoothingFor, visibleRange } from '../../public/tecnica/coach.js';

/** Curl simulado: sube en 1,5 s, pausa 0,3 s, baja en 2,5 s y descansa 0,7 s. */
function countCurls(reps, fps) {
  const tr = new RepTracker(EXERCISES.curl);
  const codo = new Ema(0.5);
  const angle = (t) => (t < 1.5 ? 160 - (110 * t) / 1.5 : t < 1.8 ? 50 : t < 4.3 ? 50 + (110 * (t - 1.8)) / 2.5 : 160);
  for (let i = 0; i < reps * 5 * fps; i++) {
    const t = i / fps;
    tr.feed(t, { codo: codo.push(angle(t % 5), smoothingFor(1 / fps)), brazo: 5, tronco: 2 });
  }
  return tr.reps;
}

describe('técnica en vivo', () => {
  it.each([8, 10, 15, 30, 60])('cuenta 15 de 15 sin correcciones a %i cuadros por segundo', (fps) => {
    const reps = countCurls(15, fps);
    expect(reps).toHaveLength(15);
    expect(reps.flatMap((r) => r.fallas)).toEqual([]);
  });

  it('el suavizado mantiene el valor de siempre a 30 cuadros/s y queda acotado', () => {
    expect(smoothingFor(1 / 30)).toBeCloseTo(0.5);
    expect(smoothingFor(1 / 10)).toBe(0.7);
    expect(smoothingFor(0)).toBe(0.5);
  });

  it('calcula qué parte de la imagen se ve al llenar la pantalla', () => {
    expect(visibleRange(720, 1280, 720, 1280)).toEqual({ x0: 0, x1: 1 });
    const r = visibleRange(1280, 720, 360, 800); // imagen acostada en pantalla de pie
    expect(r.x1 - r.x0).toBeCloseTo(0.253, 2);
  });
});
