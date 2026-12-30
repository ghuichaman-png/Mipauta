import { describe, expect, it } from 'vitest';
import {
  AHEAD, bendSide, Ema, EXERCISES, facing, ghostPose, ghostProgress, guideAt, guideFigure, LM, MEASURES, RepTracker, smoothingFor, tempoCue, visibleRange,
} from '../../public/tecnica/coach.js';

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

// ---------- Guía de la repetición ----------
/** Persona medida en reposo (px, mirando a la derecha), con los segmentos algo torcidos como en la cámara. */
const PERSONA = {
  sentadilla: { tobillo: [300, 1000], rodilla: [318, 830], cadera: [296, 655], hombro: [305, 450], codo: [310, 570], muneca: [325, 680], cabeza: [318, 385] },
  sentarsePararse: { tobillo: [330, 1000], rodilla: [345, 830], cadera: [175, 800], hombro: [190, 600], codo: [200, 710], muneca: [290, 760], cabeza: [205, 535] },
  curl: { tobillo: [300, 1240], rodilla: [302, 1060], cadera: [300, 860], hombro: [305, 620], codo: [298, 760], muneca: [340, 880], cabeza: [315, 545] },
  abduccion: { tobillo: [310, 1240], rodilla: [308, 1060], cadera: [300, 860], hombro: [280, 620], codo: [245, 750], muneca: [225, 860], cabeza: [330, 540] },
};
const persona = (k, espejo = false) => Object.fromEntries(
  Object.entries(PERSONA[k]).map(([n, [x, y]]) => [n, { x: espejo ? 720 - x : x, y }]),
);
const medir = (medida, pose) => {
  const pts = [];
  for (const n in LM) pts[LM[n][0]] = pose[n];
  return MEASURES[medida](pts, 'izq');
};
const largo = (p, a, b) => Math.hypot(p[a].x - p[b].x, p[a].y - p[b].y);

describe.each(Object.keys(EXERCISES).flatMap((k) => [[k, false], [k, true]]))('fantasma de %s (espejo: %s)', (k, espejo) => {
  const ex = EXERCISES[k];
  const ini = persona(k, espejo);

  it('con avance 0 coincide con la pose de partida', () => {
    const pose = ghostPose(ini, ex, 0);
    for (const n in pose) {
      expect(pose[n].x).toBeCloseTo(ini[n].x, 6);
      expect(pose[n].y).toBeCloseTo(ini[n].y, 6);
    }
  });

  it('con avance 1 cumple la meta y los límites de la regla', () => {
    const pose = { ...ini, ...ghostPose(ini, ex, 1) };
    expect(medir(ex.principal, pose)).toBeCloseTo(ex.meta, 4);
    for (const l of ex.limites) {
      const v = medir(l.medida, pose);
      if (l.max != null) expect(v).toBeLessThanOrEqual(l.max + 1e-6);
      if (l.min != null) expect(v).toBeGreaterThanOrEqual(l.min - 1e-6);
      if (l.maxCambio != null) expect(Math.abs(v - medir(l.medida, ini))).toBeLessThanOrEqual(l.maxCambio);
    }
  });

  it('conserva el ancla y los largos, y avanza parejo hacia la meta', () => {
    const ancla = ex.principal === 'rodilla' ? 'tobillo' : 'hombro';
    for (const g of [0.25, 0.5, 0.75, 1]) {
      const pose = { ...ini, ...ghostPose(ini, ex, g) };
      expect(pose[ancla]).toEqual(ini[ancla]);
      for (const [a, b] of [['cadera', 'hombro'], ...(ancla === 'tobillo' ? [['tobillo', 'rodilla'], ['rodilla', 'cadera']] : [['hombro', 'codo'], ['codo', 'muneca']])])
        expect(largo(pose, a, b)).toBeCloseTo(largo(ini, a, b), 6);
      const p = (medir(ex.principal, pose) - ex.reposo) / (ex.meta - ex.reposo);
      expect(p).toBeCloseTo(ghostProgress(ini, ex, g), 6);
    }
  });
});

describe('guía de la repetición', () => {
  it('reparte el ángulo entre tibia y tronco según la regla, sin pasar el límite del tronco', () => {
    const ini = persona('sentadilla'), ex = EXERCISES.sentadilla;
    const tibia = (p) => (Math.atan2(p.rodilla.x - p.tobillo.x, p.tobillo.y - p.rodilla.y) * 180) / Math.PI;
    const par = ghostPose(ini, ex, 1);
    expect(medir('tronco', { ...ini, ...par })).toBeCloseTo(tibia(par), 4);
    const inclinado = ghostPose(ini, { ...ex, troncoTibia: 1.5 }, 1);
    expect(medir('tronco', { ...ini, ...inclinado })).toBeCloseTo(1.5 * tibia(inclinado), 4);
    const tope = ghostPose(ini, { ...ex, limites: [{ medida: 'tronco', max: 15 }] }, 1);
    expect(medir('tronco', { ...ini, ...tope })).toBeCloseTo(15, 4);
    expect(medir('rodilla', { ...ini, ...tope })).toBeCloseTo(ex.meta, 4);
  });

  it('sigue el doblez correcto aunque la rodilla parta estirada de más', () => {
    const ini = { ...persona('sentadilla'), rodilla: { x: 292, y: 830 } };
    const medio = { ...ini, ...ghostPose(ini, EXERCISES.sentadilla, 0.5, -1) };
    expect(medio.rodilla.x).toBeGreaterThan(ini.rodilla.x);
    expect(medir('rodilla', { ...ini, ...ghostPose(ini, EXERCISES.sentadilla, 1, -1) })).toBeCloseTo(95, 4);
  });

  it.each(Object.entries(EXERCISES))('la figura mira hacia el mismo lado que la persona: %s', (k, ex) => {
    const lado = (pts) => facing(bendSide(pts, ex), ex);
    expect(lado(guideFigure(ex, 0.5))).toBe(1); // la figura siempre se dibuja hacia la derecha
    expect(lado(persona(k))).toBe(-lado(persona(k, true)));
    expect(lado(persona(k))).toBe(k === 'abduccion' ? -1 : 1);
  });

  it.each(Object.entries(EXERCISES))('la figura de la tarjeta va del reposo a la meta: %s', (_, ex) => {
    expect(medir(ex.principal, guideFigure(ex, 0))).toBeCloseTo(ex.reposo, 4);
    expect(medir(ex.principal, guideFigure(ex, 1))).toBeCloseTo(ex.meta, 4);
  });

  it('dice qué toca y cuánto falta', () => {
    const ex = EXERCISES.sentadilla, conPausa = { ...ex, tempo: { ...ex.tempo, pausa: 1 } };
    const dice = (e, ...a) => { const r = guideAt(e, ...a); return [r.palabra, r.detalle]; };
    expect(dice(ex, 'reposo')).toEqual(['LISTO', '']);
    expect(dice(ex, 'ida', { ida: 0.5 })).toEqual(['BAJA', '2 s']);
    expect(dice(ex, 'ida', { ida: 1.5 })).toEqual(['BAJA', '1 s']);
    expect(dice(ex, 'ida', { ida: 3, p: 0.6 })).toEqual(['BAJA', '']); // no manda a subir si aún no llega
    expect(dice(ex, 'ida', { ida: 2.1, p: 1 })).toEqual(['SUBE', '1 s']);
    expect(dice(conPausa, 'ida', { ida: 2.1, p: 1 })).toEqual(['ABAJO', 'sostén']);
    expect(dice(ex, 'vuelta', { vuelta: 0.4 })).toEqual(['SUBE', '1 s']);
    expect(dice(EXERCISES.curl, 'ida', { ida: 0.2 })).toEqual(['SUBE', '1 s']);
    expect(dice(EXERCISES.curl, 'vuelta', { vuelta: 0.2 })).toEqual(['BAJA', '2 s']);
    expect(guideAt(ex, 'ida', { ida: 0 }).g).toBe(0);
    expect(guideAt(ex, 'ida', { ida: 2 }).g).toBe(1);
    expect([tempoCue(ex), tempoCue(EXERCISES.curl)]).toEqual(['Más lento al bajar', 'Sube más controlado']);
  });

  it.each(Object.entries(EXERCISES))('el aviso en vivo coincide con el puntaje: %s', (_, ex) => {
    // factor: cuánto dura la repetición respecto del tempo de la regla
    const serie = (factor) => {
      const tr = new RepTracker(ex), ang = new Ema(0.5);
      const s = (u) => (1 - Math.cos(Math.PI * Math.max(0, Math.min(1, u)))) / 2;
      let aviso = false;
      for (let i = 0; i < 360; i++) {
        const t = i / 30, ida = ex.tempo.ida * factor, vuelta = ex.tempo.vuelta * factor;
        const p = t < 1 + ida + 0.4 ? s((t - 1) / ida) : 1 - s((t - 1.4 - ida) / vuelta);
        const a = ang.push(ex.reposo + (ex.meta - ex.reposo) * p * 1.03);
        tr.feed(t, { [ex.principal]: a });
        if (tr.phase === 'ida' && Math.min(1, tr.progress(a)) - guideAt(ex, 'ida', { ida: t - tr.rep.t0 }).g > AHEAD) aviso = true;
      }
      return { aviso, falla: tr.reps[0].fallas.some((f) => f.fase === 'ida') };
    };
    expect(serie(0.7)).toEqual({ aviso: true, falla: true });
    expect(serie(1.6)).toEqual({ aviso: false, falla: false });
  });
});
