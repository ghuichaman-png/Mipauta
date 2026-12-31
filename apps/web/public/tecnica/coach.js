// Lógica pura del entrenador en vivo: ángulos, detección de repeticiones, reglas y puntaje.
// Sin dependencias del navegador, para poder probarla con Node.

// Índices de MediaPipe Pose (33 puntos)
export const LM = {
  hombro: [11, 12], codo: [13, 14], muneca: [15, 16],
  cadera: [23, 24], rodilla: [25, 26], tobillo: [27, 28],
};
const side = (name, s) => LM[name][s === 'izq' ? 0 : 1];

// Ángulo interno en B (grados) entre BA y BC, en píxeles
export function angle3(a, b, c) {
  const v1x = a.x - b.x, v1y = a.y - b.y, v2x = c.x - b.x, v2y = c.y - b.y;
  const d = Math.hypot(v1x, v1y) * Math.hypot(v2x, v2y);
  if (!d) return NaN;
  const cos = Math.max(-1, Math.min(1, (v1x * v2x + v1y * v2y) / d));
  return (Math.acos(cos) * 180) / Math.PI;
}

// Inclinación del segmento A->B respecto de la vertical (0 = vertical), en grados
export function tiltFromVertical(a, b) {
  const dx = b.x - a.x, dy = b.y - a.y;
  return (Math.atan2(Math.abs(dx), Math.abs(dy)) * 180) / Math.PI;
}

// Medidas disponibles por ejercicio. pts: puntos ya escalados a píxeles. s: 'izq' | 'der'
export const MEASURES = {
  rodilla: (p, s) => angle3(p[side('cadera', s)], p[side('rodilla', s)], p[side('tobillo', s)]),
  cadera: (p, s) => angle3(p[side('hombro', s)], p[side('cadera', s)], p[side('rodilla', s)]),
  codo: (p, s) => angle3(p[side('hombro', s)], p[side('codo', s)], p[side('muneca', s)]),
  abduccionHombro: (p, s) => angle3(p[side('cadera', s)], p[side('hombro', s)], p[side('codo', s)]),
  tronco: (p, s) => tiltFromVertical(p[side('cadera', s)], p[side('hombro', s)]),
  brazo: (p, s) => tiltFromVertical(p[side('hombro', s)], p[side('codo', s)]),
};

// De frente se ven los dos lados: el tronco se mide por el centro, para no depender del brazo que se mueve.
const mid = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
export const isFrontal = (ex) => ex.principal === 'abduccionHombro';
export const measure = (k, p, s, ex) => (k === 'tronco' && isFrontal(ex)
  ? tiltFromVertical(mid(p[23], p[24]), mid(p[11], p[12])) : MEASURES[k](p, s));

// Los puntos de esa medida se ven y están dentro de la imagen: si no, MediaPipe los inventa y la medida no sirve.
export function measureSeen(landmarks, k, s, ex, min = 0.5) {
  const sides = k === 'tronco' && isFrontal(ex) ? ['izq', 'der'] : [s];
  return sides.every((x) => MEASURE_SEGMENTS[k].flat().every((n) => {
    const l = landmarks[side(n, x)];
    return l && (l.visibility ?? 0) >= min && l.x > 0 && l.x < 1 && l.y > 0 && l.y < 1;
  }));
}

export const MEASURE_LABEL = {
  rodilla: 'Rodilla', cadera: 'Cadera', codo: 'Codo', abduccionHombro: 'Abducción de hombro',
  tronco: 'Inclinación del tronco', brazo: 'Brazo respecto de la vertical',
};

// Segmentos que se dibujan y se ponen rojos si la regla que los usa falla
export const MEASURE_SEGMENTS = {
  rodilla: [['cadera', 'rodilla'], ['rodilla', 'tobillo']],
  cadera: [['hombro', 'cadera'], ['cadera', 'rodilla']],
  codo: [['hombro', 'codo'], ['codo', 'muneca']],
  abduccionHombro: [['cadera', 'hombro'], ['hombro', 'codo']],
  tronco: [['cadera', 'hombro']],
  brazo: [['hombro', 'codo']],
};

// Ejercicios iniciales. Valores por defecto = propuesta a revisar por el tratante.
// reposo/meta: ángulo del movimiento principal al inicio y al final del recorrido de ida.
// ida/vuelta: qué fase es concéntrica o excéntrica (solo para nombrarla y para la velocidad).
// tempo.pausa (opcional): segundos que la guía sostiene al final del recorrido.
// troncoTibia: grados que se inclina el tronco del fantasma por cada grado de la tibia (1 = paralelos).
export const EXERCISES = {
  sentadilla: {
    nombre: 'Sentadilla', vista: 'De perfil, cuerpo entero', principal: 'rodilla',
    reposo: 170, meta: 95, ida: 'excentrica', troncoTibia: 1,
    tempo: { ida: 2.0, vuelta: 1.0 },
    limites: [
      { medida: 'tronco', max: 45, aviso: 'Pecho arriba', detalle: 'Mantén el tronco más erguido al bajar' },
    ],
    msgRango: 'Baja un poco más',
  },
  sentarsePararse: {
    nombre: 'Sentarse y pararse de una silla', vista: 'De perfil, cuerpo entero', principal: 'rodilla',
    reposo: 95, meta: 165, ida: 'concentrica', troncoTibia: 1,
    tempo: { ida: 1.0, vuelta: 2.0 },
    limites: [
      { medida: 'tronco', max: 50, aviso: 'Menos impulso', detalle: 'Párate usando las piernas, sin lanzar el tronco' },
    ],
    msgRango: 'Párate completo',
  },
  curl: {
    nombre: 'Curl de bíceps', vista: 'De perfil, de la cadera hacia arriba', principal: 'codo',
    reposo: 155, meta: 55, ida: 'concentrica',
    tempo: { ida: 1.0, vuelta: 2.0 },
    limites: [
      { medida: 'brazo', max: 20, aviso: 'Codo pegado', detalle: 'Deja el codo quieto al lado del cuerpo' },
      { medida: 'tronco', maxCambio: 8, aviso: 'Sin balanceo', detalle: 'Mueve solo el antebrazo; el cuerpo quieto' },
    ],
    msgRango: 'Sube completo',
  },
  abduccion: {
    nombre: 'Elevación lateral de hombro', vista: 'De frente, de la cadera hacia arriba', principal: 'abduccionHombro',
    reposo: 20, meta: 85, ida: 'concentrica',
    tempo: { ida: 1.5, vuelta: 2.0 },
    limites: [
      { medida: 'codo', min: 145, aviso: 'Codo estirado', detalle: 'Sube con el brazo casi recto' },
      { medida: 'tronco', maxCambio: 10, aviso: 'Tronco quieto', detalle: 'No te inclines hacia el lado' },
    ],
    msgRango: 'Sube hasta la altura del hombro',
  },
};

// Lado que se mide, sin saltar de uno a otro. De frente manda el brazo más levantado (angs: ángulo de cada lado);
// de lado, el que mejor se ve. Solo cambia con una diferencia clara; durante la repetición quien llama no debe cambiarlo.
export function chooseSide(landmarks, ex, prev, angs = {}) {
  if (isFrontal(ex)) {
    const { izq, der } = angs;
    if (!Number.isFinite(izq) || !Number.isFinite(der)) return Number.isFinite(der) ? 'der' : Number.isFinite(izq) ? 'izq' : prev ?? 'izq';
    if (prev && Math.abs(izq - der) < 8) return prev;
    return (izq - der) * (ex.meta - ex.reposo) >= 0 ? 'izq' : 'der';
  }
  const { li, de, n } = sideVisibility(landmarks, ex);
  if (prev && Math.abs(li - de) < 0.12 * n) return prev;
  return li >= de ? 'izq' : 'der';
}

function sideVisibility(landmarks, ex) {
  const names = new Set();
  for (const m of [ex.principal, ...ex.limites.map((l) => l.medida)])
    for (const seg of MEASURE_SEGMENTS[m]) seg.forEach((n) => names.add(n));
  let li = 0, de = 0;
  for (const n of names) {
    li += landmarks[LM[n][0]]?.visibility ?? 0;
    de += landmarks[LM[n][1]]?.visibility ?? 0;
  }
  return { li, de, n: names.size };
}

export function visibleEnough(landmarks, ex, s, min = 0.5) {
  for (const seg of MEASURE_SEGMENTS[ex.principal])
    for (const n of seg) if ((landmarks[side(n, s)]?.visibility ?? 0) < min) return false;
  return true;
}

// Ancho de los hombros respecto del largo del tronco, en la imagen: cerca de 0,75 de frente y casi 0 de perfil.
// NaN si no se ven un hombro y una cadera: sin eso no se sabe. aspect: ancho/alto de la imagen.
export function shoulderSpread(landmarks, aspect = 1) {
  const seen = (n) => LM[n].some((i) => (landmarks[i]?.visibility ?? 0) >= 0.35);
  if (!seen('hombro') || !seen('cadera')) return NaN;
  const [a, b, c, d] = [11, 12, 23, 24].map((i) => ({ x: landmarks[i].x * aspect, y: landmarks[i].y }));
  const h = mid(a, b), k = mid(c, d), tronco = Math.hypot(h.x - k.x, h.y - k.y);
  return tronco > 0.03 ? Math.hypot(a.x - b.x, a.y - b.y) / tronco : NaN;
}
// Desde qué ancho se considera que no está de perfil (0,45 ≈ girado 35°). En la serie es más tolerante, para no
// interrumpir por poco. Propuesta por ajustar con videos de perfil.
export const PERFIL = { empezar: 0.45, serie: 0.55 };

// Revisa si el cuerpo que el ejercicio necesita se ve en la imagen. Es tolerante a propósito:
// solo bloquea si falta un punto o la persona se ve muy chica; el centrado es solo una sugerencia.
// landmarks normalizados (0-1). Devuelve { ok, msg, hint, box, parts } (parts: cada punto y si se ve).
// view: franja horizontal de la imagen que se ve en pantalla (0-1), para sugerir el centrado.
// spread, maxSpread: ancho de hombros (se puede pasar suavizado) y máximo aceptado en los ejercicios de perfil.
export function framing(landmarks, ex, s, view = { x0: 0, x1: 1 }, aspect = 1, spread = shoulderSpread(landmarks, aspect), maxSpread = PERFIL.empezar) {
  const names = new Set();
  for (const m of [ex.principal, ...ex.limites.map((l) => l.medida)])
    for (const seg of MEASURE_SEGMENTS[m]) seg.forEach((n) => names.add(n));
  const inside = (l) => l && (l.visibility ?? 0) >= 0.35 && l.x > 0.01 && l.x < 0.99 && l.y > 0.01 && l.y < 0.99;
  const parts = [...names].map((n) => { const l = landmarks[side(n, s)]; return { n, l, ok: inside(l) }; });
  const missing = parts.filter((p) => !p.ok).map((p) => p.n);
  const vis = parts.filter((p) => p.ok).map((p) => p.l);
  const box = vis.length
    ? { x0: Math.min(...vis.map((l) => l.x)), x1: Math.max(...vis.map((l) => l.x)), y0: Math.min(...vis.map((l) => l.y)), y1: Math.max(...vis.map((l) => l.y)) }
    : null;
  // De frente, el ángulo de una rodilla o un codo se aplasta en la imagen y no sirve: es lo primero que se corrige.
  if (!isFrontal(ex) && spread > maxSpread) return { ok: false, girar: true, msg: 'Ponte de perfil', hint: 'Gira tu cuerpo: un hombro hacia el celular', box, parts };
  if (missing.length) {
    const pies = missing.includes('tobillo'), rodillas = missing.includes('rodilla');
    const manos = missing.includes('muneca') || missing.includes('codo');
    const fuera = parts.filter((p) => !p.ok && p.l && (p.l.y >= 0.99 || p.l.y <= 0.01 || p.l.x >= 0.99 || p.l.x <= 0.01));
    const msg = pies || rodillas ? 'No veo tus pies' : manos ? 'No veo tus manos' : 'No te veo completo';
    const hint = fuera.length ? 'Aléjate un paso o apunta el celular más abajo' : isFrontal(ex) ? 'Que nada te tape' : 'Ponte de perfil y que nada te tape';
    return { ok: false, msg, hint, box, parts };
  }
  if (box.y1 - box.y0 < 0.22 && !(isFrontal(ex) && Math.abs(landmarks[11].x - landmarks[12].x) > 0.25 * (view.x1 - view.x0))) return { ok: false, msg: 'Te veo muy lejos', hint: 'Acércate un paso', box, parts };
  if (isFrontal(ex)) {
    // ¿Cabrán los codos al levantar los brazos? Solo largo del brazo por ancho/alto de la imagen (aspect).
    const out = ['izq', 'der'].some((x) => {
      const h = landmarks[side('hombro', x)], c = landmarks[side('codo', x)], o = landmarks[side('hombro', x === 'izq' ? 'der' : 'izq')];
      if (!h || !c || !o || (c.visibility ?? 0) < 0.35) return false;
      const x1 = h.x + Math.sign(h.x - o.x) * Math.hypot(c.x - h.x, (c.y - h.y) / aspect);
      return x1 < view.x0 || x1 > view.x1;
    });
    if (out) return { ok: false, msg: 'Aléjate un paso', hint: 'Al subir los brazos te sales de la pantalla', box, parts };
  }
  const cx = (box.x0 + box.x1) / 2;
  const margin = 0.15 * (view.x1 - view.x0);
  const hint = cx < view.x0 + margin || cx > view.x1 - margin ? 'Si puedes, ponte más al centro' : '';
  return { ok: true, msg: 'Te veo bien', hint, box, parts };
}

// Peso del suavizado según el tiempo entre cuadros: 0.5 a 30 cuadros/s, y hasta 0.7 en celulares lentos,
// para que el ángulo no se atrase más en unos teléfonos que en otros.
export const smoothingFor = (dt) => (dt > 0 ? Math.min(0.7, Math.max(0.3, 1 - 0.5 ** (dt * 30))) : 0.5);

// Franja horizontal visible cuando la imagen (vw × vh) llena la pantalla (sw × sh) recortando lo que sobra.
export function visibleRange(vw, vh, sw, sh) {
  const w = Math.min(1, (sw / sh) / (vw / vh));
  return { x0: (1 - w) / 2, x1: (1 + w) / 2 };
}

// Descarta saltos imposibles: MediaPipe a veces confunde un punto por unos cuadros. Si el salto dura más de HOLD_T, se acepta.
const MAX_SPEED = 600, HOLD_T = 0.25; // grados por segundo; segundos
export class JumpFilter {
  constructor() { this.v = null; this.t = null; }
  push(a, t) {
    if (!Number.isFinite(a)) return NaN;
    if (this.v != null && t - this.t < HOLD_T && Math.abs(a - this.v) > Math.max(12, MAX_SPEED * (t - this.t))) return NaN;
    this.v = a; this.t = t;
    return a;
  }
}

// Suavizado exponencial simple
export class Ema {
  constructor(alpha = 0.45) { this.a = alpha; this.v = null; }
  push(x, a = this.a) { if (!Number.isFinite(x)) return this.v; this.v = this.v == null ? x : this.v + a * (x - this.v); return this.v; }
  reset() { this.v = null; }
}

const START = 0.12, TURN = 0.15, END = 0.1, MIN_COUNT = 0.5, HOLD = 0.05;
// Quieto: el recorrido varía menos de STILL_P durante STILL_T s. REST_MAX: hasta dónde se acepta un reposo que no
// llega al ángulo de la regla (sentado, brazo apoyado). Solo sirve para detectar; el rango se puntúa con la regla.
const STILL_P = 0.05, STILL_T = 0.8, REST_MAX = 0.3;
// MIN_REP: una repetición más corta (s) es ruido de la cámara. FAULT_T: lo que debe durar una falla para avisarla.
// RANGE_TOL: error de medición (grados) que no se cobra como falta de recorrido.
const MIN_REP = 0.6, FAULT_T = 0.2, RANGE_TOL = 3;

// Contador de repeticiones con reglas. Se alimenta cuadro a cuadro con feed(t, medidas).
// t en segundos. medidas: { principal: ángulo, [medida]: valor }.
// Devuelve eventos: { tipo: 'inicio' | 'giro' | 'rep' | 'limite', ... }
export class RepTracker {
  constructor(ex) { this.ex = ex; this.reps = []; this.reset(); }

  reset() {
    this.phase = 'reposo';
    this.lastRestT = null;
    this.rep = null;
    this.prevA = null; this.prevT = null;
    this.vel = new Ema(0.35);
    this.rest = 0; // avance en que la persona descansa de verdad
    this.stillP = null; this.stillT = null;
  }

  // Segundos que lleva quieta en el mismo punto
  still(t, p) {
    if (this.stillP == null || Math.abs(p - this.stillP) > STILL_P) { this.stillP = p; this.stillT = t; }
    return t - this.stillT;
  }

  progress(a) { const { reposo, meta } = this.ex; return (a - reposo) / (meta - reposo); }

  feed(t, m) {
    const ev = [];
    const a = m[this.ex.principal];
    if (!Number.isFinite(a)) return ev;
    const p = this.progress(a);
    let w = null;
    if (this.prevT != null && t > this.prevT) w = this.vel.push(Math.abs(a - this.prevA) / (t - this.prevT));
    this.prevA = a; this.prevT = t;

    const quieta = this.still(t, p) >= STILL_T, nuevo = Math.max(0, Math.min(REST_MAX, p));
    if (this.phase === 'reposo' && quieta) this.rest = nuevo;
    // Movió algo y se quedó quieta cerca del reposo: no era una repetición
    if (this.phase === 'ida' && quieta && this.rep.pMax < MIN_COUNT && p < REST_MAX + END) {
      this.phase = 'reposo'; this.rep = null; this.rest = nuevo; ev.push({ tipo: 'cancelada' });
    }
    if (this.phase === 'reposo') {
      if (p < this.rest + START) { this.lastRestT = t; this.baseline = { ...m }; }
      else if (p > this.rest + TURN + 0.05) {
        this.phase = 'ida';
        this.rep = {
          t0: this.lastRestT ?? t, pMax: p, pFirst: p, tMax: t, tHoldEnd: t, aHoldEnd: a, aMin: a, aMax: a,
          velIdaMax: 0, velVueltaMax: 0, fallas: new Set(), desde: {}, base: this.baseline ?? { ...m },
        };
        ev.push({ tipo: 'inicio' });
      }
    }
    const r = this.rep;
    if (r && this.phase !== 'reposo') {
      r.aMin = Math.min(r.aMin, a); r.aMax = Math.max(r.aMax, a);
      if (this.phase === 'ida') {
        if (w != null) r.velIdaMax = Math.max(r.velIdaMax, w);
        if (p > r.pMax) { r.pMax = p; if (p > r.pFirst + HOLD) { r.pFirst = p; r.tMax = t; } }
        if (p >= r.pMax - HOLD) { r.tHoldEnd = t; r.aHoldEnd = a; }
        if (p < r.pMax - TURN) { this.phase = 'vuelta'; ev.push({ tipo: 'giro', alcanzado: r.pMax >= 1 }); }
      } else if (this.phase === 'vuelta') {
        if (w != null) r.velVueltaMax = Math.max(r.velVueltaMax, w);
        if (p > r.pMax) { this.phase = 'ida'; r.pMax = p; r.tHoldEnd = t; r.aHoldEnd = a; } // volvió a profundizar
        else if (p < this.rest + END || (quieta && p < REST_MAX + END)) {
          r.t1 = p < this.rest + END ? t : this.stillT; r.a1 = a;
          if (quieta) this.rest = nuevo;
          this.phase = 'reposo';
          this.lastRestT = t;
          this.rep = null;
          if (r.pMax >= MIN_COUNT && r.t1 - r.t0 >= MIN_REP) ev.push({ tipo: 'rep', rep: this.finish(r) });
        }
      }
      // Límites en vivo
      if (this.rep) for (const l of this.ex.limites) {
        const v = m[l.medida];
        if (!Number.isFinite(v)) continue;
        const ref = r.base?.[l.medida];
        const bad = (l.max != null && v > l.max) || (l.min != null && v < l.min) ||
          (l.maxCambio != null && Number.isFinite(ref) && Math.abs(v - ref) > l.maxCambio);
        if (!bad) delete r.desde[l.medida]; else r.desde[l.medida] ??= t;
        if (bad && r.pMax > REST_MAX && t - r.desde[l.medida] >= FAULT_T && !r.fallas.has(l.medida)) { r.fallas.add(l.medida); ev.push({ tipo: 'limite', limite: l, valor: v }); }
      }
    }
    return ev;
  }

  // Estado en vivo de cada límite (para pintar rojo/verde)
  liveFaults(m) {
    const out = {};
    const base = this.rep?.base ?? this.baseline;
    for (const l of this.ex.limites) {
      const v = m[l.medida];
      const ref = base?.[l.medida];
      out[l.medida] = this.phase !== 'reposo' && Number.isFinite(v) && ((l.max != null && v > l.max) || (l.min != null && v < l.min) ||
        (l.maxCambio != null && Number.isFinite(ref) && Math.abs(v - ref) > l.maxCambio));
    }
    return out;
  }

  finish(r) {
    const ex = this.ex;
    // ida = desde que sale del reposo hasta llegar al final del recorrido; pausa = tiempo sostenido ahí;
    // vuelta = desde que deja el final hasta volver al reposo
    const ida = r.tMax - r.t0, pausa = r.tHoldEnd - r.tMax, vuelta = r.t1 - r.tHoldEnd;
    const conc = ex.ida === 'concentrica' ? 'ida' : 'vuelta';
    // Velocidad media de la fase concéntrica (recorrido / tiempo): menos ruidosa que el pico cuadro a cuadro
    const durConc = conc === 'ida' ? ida : vuelta;
    const romConc = conc === 'ida' ? Math.abs(r.aHoldEnd - this.ex.reposo) : Math.abs(r.aHoldEnd - r.a1);
    const velConc = durConc > 0 ? romConc / durConc : 0;
    const velPico = conc === 'ida' ? r.velIdaMax : r.velVueltaMax;
    const fallas = [];
    let score = 100;
    if (r.pMax < 1 - RANGE_TOL / Math.abs(ex.meta - ex.reposo)) { fallas.push({ tipo: 'rango', aviso: ex.msgRango, detalle: `Llegaste al ${Math.round(r.pMax * 100)}% del recorrido` }); score -= Math.round(40 * Math.min(1, (1 - r.pMax) / 0.5)); }
    for (const fase of ['ida', 'vuelta']) {
      const min = ex.tempo[fase];
      const dur = fase === 'ida' ? ida : vuelta;
      if (min && dur < min * 0.8) {
        fallas.push({ tipo: 'tempo', fase, aviso: tempoCue(ex, fase), detalle: `Tardaste ${dur.toFixed(1)} s; la meta es ${min} s o más` });
        score -= 15;
      }
    }
    for (const l of ex.limites) if (r.fallas.has(l.medida)) { fallas.push({ tipo: 'limite', medida: l.medida, aviso: l.aviso, detalle: l.detalle }); score -= 20; }
    const rep = {
      n: this.reps.length + 1,
      score: Math.max(0, score),
      rangoPct: Math.round(Math.min(r.pMax, 1.2) * 100),
      angMin: Math.round(r.aMin), angMax: Math.round(r.aMax),
      ida: +ida.toFixed(2), pausa: +pausa.toFixed(2), vuelta: +vuelta.toFixed(2),
      velConc: Math.round(velConc), velPico: Math.round(velPico),
      fallas,
    };
    const best = Math.max(...this.reps.map((x) => x.velConc), rep.velConc);
    rep.perdidaVel = best > 0 ? Math.round((1 - rep.velConc / best) * 100) : 0;
    this.reps.push(rep);
    return rep;
  }

  summary() {
    const n = this.reps.length;
    if (!n) return null;
    const avg = (k) => Math.round(this.reps.reduce((s, r) => s + r[k], 0) / n * 10) / 10;
    const vels = this.reps.map((r) => r.velConc);
    const first = vels[0], last = vels[n - 1];
    return {
      reps: n, scoreProm: avg('score'), idaProm: avg('ida'), vueltaProm: avg('vuelta'),
      perdidaSerie: first > 0 ? Math.round((1 - last / Math.max(...vels)) * 100) : 0,
      validas: this.reps.filter((r) => !r.fallas.some((f) => f.tipo === 'rango')).length,
    };
  }
}

// Velocidad angular útil en la fase: nombre de la fase actual en lenguaje del paciente
export function phaseName(ex, phase) {
  if (phase === 'reposo') return 'Listo';
  const exc = (phase === 'ida') === (ex.ida === 'excentrica');
  return exc ? 'Excéntrica' : 'Concéntrica';
}

// ---------- Guía de la repetición: fantasma y figura ----------
// ini: puntos de partida en píxeles { hombro, codo, muneca, cadera, rodilla, tobillo, cabeza? } del lado que se mide.
// g: avance de la repetición, 0 (partida) a 1 (meta).

const RAD = Math.PI / 180;
const mix = (a, b, g) => a + (b - a) * g;
const TRIO = {
  rodilla: ['cadera', 'rodilla', 'tobillo'],
  codo: ['hombro', 'codo', 'muneca'],
  abduccionHombro: ['cadera', 'hombro', 'codo'],
};
const trio = (pts, medida) => TRIO[medida].map((n) => pts[n]);

// Hacia qué lado se dobla la articulación principal (1 o -1). Dice si la persona mira a la derecha o a la izquierda.
const giroDe = ([a, b, c]) => ((a.x - b.x) * (c.y - b.y) - (a.y - b.y) * (c.x - b.x) >= 0 ? 1 : -1);
export const bendSide = (pts, ex) => giroDe(trio(pts, ex.principal));
export const facing = (giro, ex) => (ex.principal === 'codo' ? giro : -giro); // 1 = derecha de la imagen

// Inclinación con signo de A->B: 0 = vertical hacia arriba, positiva = hacia donde mira la persona (f)
const tilt = (a, b, f) => Math.atan2(f * (b.x - a.x), a.y - b.y) / RAD;
const from = (o, len, deg, f) => ({ x: o.x + f * len * Math.sin(deg * RAD), y: o.y - len * Math.cos(deg * RAD) });
const dist = (a, b) => Math.hypot(b.x - a.x, b.y - a.y);

// Final del recorrido de pie o agachado: con la rodilla en la meta y el tronco según la tibia (sin pasar su límite),
// busca la inclinación que deja el hombro sobre el tobillo, para que la figura quede en equilibrio.
function legsAt(rodilla, L, ex) {
  const flex = 180 - rodilla;
  const max = ex.limites.find((l) => l.medida === 'tronco' && l.max != null)?.max ?? 90;
  const trunk = (tibia) => Math.min(max, tibia * (ex.troncoTibia ?? 1));
  let lo = 0, hi = Math.max(0, Math.min(90, flex));
  for (let i = 0; i < 30; i++) {
    const s = (lo + hi) / 2;
    const x = L.tibia * Math.sin(s * RAD) + L.muslo * Math.sin((s - flex) * RAD) + L.tronco * Math.sin(trunk(s) * RAD);
    if (x > 0) hi = s; else lo = s;
  }
  return { tibia: lo, muslo: lo - flex, tronco: trunk(lo) };
}

// Gira C alrededor de B desde su ángulo de partida hasta `meta` (ángulo interno ABC), con BA como referencia.
function turn([a, b, c], a2, b2, meta, g, giro) {
  const abs = (p, q) => Math.atan2(q.y - p.y, q.x - p.x) / RAD;
  let ini = (((abs(b, c) - abs(b, a)) * giro) % 360 + 360) % 360;
  if (ini > 270) ini -= 360;
  const ang = (abs(b2, a2) + giro * mix(ini, meta, g)) * RAD, len = dist(b, c);
  return { x: b2.x + len * Math.cos(ang), y: b2.y + len * Math.sin(ang) };
}

// Pose del fantasma con las medidas de la propia persona. Solo usa las reglas del ejercicio.
export function ghostPose(ini, ex, g, giro = bendSide(ini, ex)) {
  if (ex.principal === 'rodilla') { // de lado, anclado al tobillo
    const f = -giro;
    const L = { tibia: dist(ini.tobillo, ini.rodilla), muslo: dist(ini.rodilla, ini.cadera), tronco: dist(ini.cadera, ini.hombro) };
    const fin = legsAt(ex.meta, L, ex);
    const rodilla = from(ini.tobillo, L.tibia, mix(tilt(ini.tobillo, ini.rodilla, f), fin.tibia, g), f);
    const cadera = from(rodilla, L.muslo, mix(tilt(ini.rodilla, ini.cadera, f), fin.muslo, g), f);
    const t0 = tilt(ini.cadera, ini.hombro, f), tronco = mix(t0, fin.tronco, g);
    const hombro = from(cadera, L.tronco, tronco, f);
    const pose = { tobillo: ini.tobillo, rodilla, cadera, hombro };
    if (ini.cabeza) pose.cabeza = from(hombro, dist(ini.hombro, ini.cabeza), tilt(ini.hombro, ini.cabeza, f) + tronco - t0, f);
    return pose;
  }
  const { hombro, cadera, cabeza } = ini; // anclado al hombro, con el cuerpo quieto
  const base = cabeza ? { hombro, cadera, cabeza } : { hombro, cadera };
  if (ex.principal === 'codo') return { ...base, codo: ini.codo, muneca: turn(trio(ini, 'codo'), hombro, ini.codo, ex.meta, g, giro) };
  const codo = turn(trio(ini, 'abduccionHombro'), cadera, hombro, ex.meta, g, giro);
  const recto = Math.max(angle3(hombro, ini.codo, ini.muneca), ex.limites.find((l) => l.medida === 'codo')?.min ?? 0);
  return { ...base, codo, muneca: turn(trio(ini, 'codo'), hombro, codo, recto, g, giroDe(trio(ini, 'codo'))) };
}

// Avance del fantasma en la misma escala que RepTracker.progress, para comparar persona y guía.
export function ghostProgress(ini, ex, g) {
  const p0 = (angle3(...trio(ini, ex.principal)) - ex.reposo) / (ex.meta - ex.reposo);
  return mix(p0, 1, g);
}

// Figura de la tarjeta: cuerpo tipo (largos de la referencia) que mira a la derecha, con el tobillo en 0,0.
const BODY = { tibia: 74, muslo: 78, tronco: 84, brazo: 50, antebrazo: 48, cabeza: 40 };
export function guideFigure(ex, g, ambos = false) {
  const tobillo = { x: 0, y: 0 }, piernas = ex.principal === 'rodilla';
  const sentado = piernas && ex.meta > ex.reposo;
  const a = !piernas ? { tibia: 0, muslo: 0, tronco: 0 } : sentado ? { tibia: 0, muslo: ex.reposo - 180, tronco: 0 } : legsAt(ex.reposo, BODY, ex);
  const rodilla = from(tobillo, BODY.tibia, a.tibia, 1), cadera = from(rodilla, BODY.muslo, a.muslo, 1);
  const hombro = from(cadera, BODY.tronco, a.tronco, 1), cabeza = from(hombro, BODY.cabeza, a.tronco, 1);
  const frente = ex.principal === 'abduccionHombro';
  if (frente) { tobillo.x = rodilla.x = 15; cadera.x = 13; hombro.x = 24; } // de frente se ven los dos lados
  const brazo = frente ? 180 - ex.reposo + tilt(cadera, hombro, 1) : 180;
  const codo = from(hombro, BODY.brazo, brazo, 1);
  const muneca = from(codo, BODY.antebrazo, frente ? brazo : ex.principal === 'codo' ? ex.reposo : 170, 1);
  const ini = { tobillo, rodilla, cadera, hombro, cabeza, codo, muneca };
  const pose = { ...ini, ...ghostPose(ini, ex, g) };
  if (piernas) { // los brazos acompañan; en la sentadilla van al frente, como en la referencia aprobada
    const k = sentado ? 0 : g;
    pose.codo = from(pose.hombro, BODY.brazo, mix(180, 120, k), 1);
    pose.muneca = from(pose.codo, BODY.antebrazo, mix(170, 80, k), 1);
  }
  if (frente) pose.otro = Object.fromEntries(Object.entries(ambos ? pose : ini).map(([n, q]) => [n, { x: -q.x, y: q.y }]));
  return pose;
}

// Avanza parejo y frena al llegar. Sin arranque lento: cuando parte el reloj la persona ya viene en movimiento,
// y así el aviso en vivo coincide con el puntaje de tempo de RepTracker.
const ease = (u) => { const v = Math.max(0, Math.min(1, u)); return (v + Math.sin((Math.PI / 2) * v)) / 2; };

// Qué toca ahora según el ritmo de la regla. fase: la de RepTracker; ida y vuelta: segundos desde que empezó cada una;
// p: avance de la persona. Al terminar la ida, el fantasma espera en la meta hasta que la persona se devuelve.
export function guideAt(ex, fase, { ida = 0, vuelta = 0, p = 0 } = {}) {
  const baja = ex.ida === 'excentrica', { tempo } = ex, pausa = tempo.pausa ?? 0;
  const IR = baja ? 'BAJA' : 'SUBE', VOLVER = baja ? 'SUBE' : 'BAJA';
  const seg = (s) => (s > 0 ? `${Math.ceil(s - 1e-6)} s` : '');
  if (fase === 'reposo') return { g: 0, palabra: 'LISTO', detalle: '' };
  if (fase === 'vuelta') return { g: 1 - ease(vuelta / tempo.vuelta), palabra: VOLVER, detalle: seg(tempo.vuelta - vuelta) };
  if (ida < tempo.ida) return { g: ease(ida / tempo.ida), palabra: IR, detalle: seg(tempo.ida - ida) };
  if (p < 1 - HOLD) return { g: 1, palabra: IR, detalle: '' };
  if (ida < tempo.ida + pausa) return { g: 1, palabra: baja ? 'ABAJO' : 'ARRIBA', detalle: 'sostén' };
  return { g: 1, palabra: VOLVER, detalle: seg(tempo.vuelta) };
}

// Repetición tras repetición al ritmo de la regla, sin cámara: la usan "Así se hace", "Hacer con la figura" y el panel.
// t: segundos desde que partió. Devuelve lo de guideAt más el número de repetición (desde 1) y la fase.
export const LOOP_REST = 0.8;
export function repLoop(ex, t) {
  const { ida, vuelta, pausa = 0 } = ex.tempo, total = LOOP_REST + ida + pausa + vuelta;
  const rep = Math.floor(t / total) + 1;
  let s = t % total;
  if (s < LOOP_REST) return { ...guideAt(ex, 'reposo'), rep, fase: 'reposo' };
  s -= LOOP_REST;
  if (s < ida + pausa) {
    const now = guideAt(ex, 'ida', { ida: s, p: 1 });
    return s < ida ? { ...now, rep, fase: 'ida' } : { ...now, detalle: `sostén ${Math.ceil(ida + pausa - s - 1e-6)} s`, rep, fase: 'pausa' };
  }
  return { ...guideAt(ex, 'vuelta', { vuelta: s - ida - pausa }), rep, fase: 'vuelta' };
}

// Cómo se dibuja la figura: segmentos y articulaciones de las poses de guideFigure y ghostPose.
export const JOINTS = ['hombro', 'codo', 'muneca', 'cadera', 'rodilla', 'tobillo'];
export const BONES = [['tobillo', 'rodilla'], ['rodilla', 'cadera'], ['cadera', 'hombro'], ['hombro', 'codo'], ['codo', 'muneca']];
export const mainJoints = (ex) => TRIO[ex.principal];
export const poseAngle = (pose, ex) => angle3(...trio(pose, ex.principal));

// ---------- Reglas del tratante ----------
// Llegan en la dirección de la página, como JSON en base64url. Mismos límites que `cameraRules` en packages/shared.
export function decodeRules(text) {
  const bin = atob(text.replace(/-/g, '+').replace(/_/g, '/'));
  return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(Uint8Array.from(bin, (c) => c.charCodeAt(0))));
}

// Reglas validadas y combinadas con la plantilla del movimiento; lanza un error si algo no cumple.
export function applyRules(tpl, r) {
  const need = (ok, what) => { if (!ok) throw new Error(`Regla inválida: ${what}`); };
  const num = (v, lo, hi, what) => { need(typeof v === 'number' && v >= lo && v <= hi, what); return v; };
  const deg = (v, what) => { need(Number.isInteger(v), what); return num(v, 0, 180, what); };
  const text = (v, lo, hi, what) => { need(typeof v === 'string', what); const s = v.trim(); need(s.length >= lo && s.length <= hi, what); return s; };
  need(r && typeof r === 'object' && r.tempo && typeof r.tempo === 'object', 'formato');
  const reposo = deg(r.reposo, 'reposo'), meta = deg(r.meta, 'meta');
  need(Math.abs(meta - reposo) >= 15, 'recorrido');
  const tempo = { ida: num(r.tempo.ida, 0.3, 10, 'ida'), vuelta: num(r.tempo.vuelta, 0.3, 10, 'vuelta'), pausa: num(r.tempo.pausa ?? 0, 0, 10, 'pausa') };
  need(Array.isArray(r.limites) && r.limites.length <= 4, 'avisos');
  const limites = r.limites.map((l) => {
    need(l && Object.hasOwn(MEASURES, l.medida), 'medida');
    const kinds = ['max', 'min', 'maxCambio'].filter((k) => l[k] !== undefined);
    need(kinds.length === 1, 'tipo de aviso');
    return { medida: l.medida, [kinds[0]]: num(l[kinds[0]], 0, 180, 'grados'), aviso: text(l.aviso, 1, 24, 'aviso'), detalle: text(l.detalle, 0, 80, 'detalle') };
  });
  const out = { ...tpl, reposo, meta, tempo, limites, msgRango: text(r.msgRango, 0, 40, 'mensaje') || tpl.msgRango };
  if (r.troncoTibia !== undefined) out.troncoTibia = num(r.troncoTibia, 0, 3, 'troncoTibia');
  return out;
}

// Aviso de ritmo: la persona va más de 15 % del recorrido por delante del fantasma en la ida.
export const AHEAD = 0.15;
export const tempoCue = (ex, fase = 'ida') => ((fase === 'ida') === (ex.ida === 'excentrica') ? 'Más lento al bajar' : 'Sube más controlado');

// ---------- Medir un video del equipo ----------
// Se usa en el panel para proponer las reglas. No guarda cuadros: recibe solo los puntos del cuerpo.
const median = (v) => { const s = [...v].sort((a, b) => a - b), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };

// Ángulo principal en el tiempo, del lado que corresponde: de lado, el que mejor se ve; de frente, el brazo que más se mueve.
// frames: [{ t, lms }], con lms los puntos normalizados de ese cuadro o null. w, h: tamaño del video.
// Devuelve { samples: [{ t, a }], seen }, con seen = parte de los cuadros en que se vio la articulación (0-1).
export function videoAngles(frames, ex, w, h) {
  const sides = ['izq', 'der'].map((s) => {
    const jump = new JumpFilter(), ema = new Ema(), samples = [];
    let last = null, vis = 0;
    for (const { t, lms } of frames) {
      if (!lms || !visibleEnough(lms, ex, s, 0.35)) continue;
      for (const n of TRIO[ex.principal]) vis += lms[side(n, s)].visibility ?? 0;
      const pts = lms.map((l) => ({ x: l.x * w, y: l.y * h }));
      const a = ema.push(jump.push(measure(ex.principal, pts, s, ex), t), smoothingFor(last === null ? 0 : t - last));
      last = t;
      if (a !== null) samples.push({ t, a });
    }
    const v = samples.map((x) => x.a);
    return { samples, seen: frames.length ? samples.length / frames.length : 0, rank: isFrontal(ex) ? Math.max(...v) - Math.min(...v) : vis };
  });
  const best = sides[1].rank > sides[0].rank ? sides[1] : sides[0];
  return { samples: best.samples, seen: best.seen };
}

// Recorrido y ritmo de una serie de ángulos [{ t, a }]: { reposo, meta, tempo, reps }, o null con menos de 2 repeticiones.
// El recorrido con que se separan las repeticiones sale del propio video, no de la plantilla: así también se mide uno más corto.
export function measureReps(samples, tpl) {
  if (samples.length < 10) return null;
  const sorted = samples.map((s) => s.a).sort((x, y) => x - y);
  const at = (q) => sorted[Math.round(q * (sorted.length - 1))];
  const lo = at(0.03), hi = at(0.97), sube = tpl.meta > tpl.reposo;
  if (hi - lo < 15) return null;
  const raw = [];
  class Meter extends RepTracker {
    finish(r) { raw.push(r); return super.finish(r); }
  }
  const tracker = new Meter({ ...tpl, reposo: sube ? lo : hi, meta: sube ? hi : lo, limites: [] });
  for (const { t, a } of samples) tracker.feed(t, { [tpl.principal]: a });
  if (tracker.reps.length < 2) return null;

  const band = Math.max(2, 0.025 * (hi - lo)); // cerca del extremo: lo que se mueve quien "sostiene"
  const cycles = raw.map((r, i) => {
    const from = i ? raw[i - 1].tHoldEnd : -Infinity;
    const before = samples.filter((s) => s.t > from && s.t <= r.tMax).map((s) => s.a);
    const fin = sube ? r.aMax : r.aMin;
    const held = samples.filter((s) => s.t >= r.t0 && s.t <= r.t1 && Math.abs(s.a - fin) <= band);
    return { ini: sube ? Math.min(...before) : Math.max(...before), fin, pausa: held.length ? held[held.length - 1].t - held[0].t : 0, dura: r.t1 - r.t0 };
  });
  // En una serie las repeticiones se parecen. Si no, el video tiene otra cosa o la pose se ve mal: mejor no proponer números.
  const finMed = median(cycles.map((c) => c.fin)), duraMed = median(cycles.map((c) => c.dura));
  const parecidas = cycles.filter((c) => Math.abs(c.fin - finMed) <= Math.max(8, 0.15 * (hi - lo)) && Math.abs(c.dura - duraMed) <= 0.4 * duraMed);
  if (parecidas.length < 2 || parecidas.length < 0.7 * cycles.length) return null;
  const reposo = Math.round(median(cycles.map((c) => c.ini))), meta = Math.round(median(cycles.map((c) => c.fin)));
  if (Math.abs(meta - reposo) < 15) return null;
  const half = (s) => Math.round(s * 2) / 2;
  const fase = (k) => Math.min(10, Math.max(0.5, half(median(tracker.reps.map((r) => r[k])))));
  const pausa = median(cycles.map((c) => c.pausa));
  return { reposo, meta, tempo: { ida: fase('ida'), vuelta: fase('vuelta'), pausa: pausa >= 0.5 ? Math.min(10, half(pausa)) : 0 }, reps: tracker.reps.length };
}
