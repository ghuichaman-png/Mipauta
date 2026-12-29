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
export const EXERCISES = {
  sentadilla: {
    nombre: 'Sentadilla', vista: 'De lado, cuerpo entero', principal: 'rodilla',
    reposo: 170, meta: 95, ida: 'excentrica',
    tempo: { ida: 2.0, vuelta: 1.0 },
    limites: [
      { medida: 'tronco', max: 45, aviso: 'Pecho arriba', detalle: 'Mantén el tronco más erguido al bajar' },
    ],
    msgRango: 'Baja un poco más',
  },
  sentarsePararse: {
    nombre: 'Sentarse y pararse de una silla', vista: 'De lado, cuerpo entero', principal: 'rodilla',
    reposo: 95, meta: 165, ida: 'concentrica',
    tempo: { ida: 1.0, vuelta: 2.0 },
    limites: [
      { medida: 'tronco', max: 50, aviso: 'Menos impulso', detalle: 'Párate usando las piernas, sin lanzar el tronco' },
    ],
    msgRango: 'Párate completo',
  },
  curl: {
    nombre: 'Curl de bíceps', vista: 'De lado, de la cadera hacia arriba', principal: 'codo',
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

// Elige el lado más visible para los puntos del ejercicio
export function pickSide(landmarks, ex) {
  const names = new Set();
  for (const m of [ex.principal, ...ex.limites.map((l) => l.medida)])
    for (const seg of MEASURE_SEGMENTS[m]) seg.forEach((n) => names.add(n));
  let li = 0, de = 0;
  for (const n of names) {
    li += landmarks[LM[n][0]]?.visibility ?? 0;
    de += landmarks[LM[n][1]]?.visibility ?? 0;
  }
  return li >= de ? 'izq' : 'der';
}

export function visibleEnough(landmarks, ex, s, min = 0.5) {
  for (const seg of MEASURE_SEGMENTS[ex.principal])
    for (const n of seg) if ((landmarks[side(n, s)]?.visibility ?? 0) < min) return false;
  return true;
}

// Revisa si el cuerpo que el ejercicio necesita se ve en la imagen. Es tolerante a propósito:
// solo bloquea si falta un punto o la persona se ve muy chica; el centrado es solo una sugerencia.
// landmarks normalizados (0-1). Devuelve { ok, msg, hint, box, parts } (parts: cada punto y si se ve).
// view: franja horizontal de la imagen que se ve en pantalla (0-1), para sugerir el centrado.
export function framing(landmarks, ex, s, view = { x0: 0, x1: 1 }) {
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
  if (missing.length) {
    const pies = missing.includes('tobillo'), rodillas = missing.includes('rodilla');
    const manos = missing.includes('muneca') || missing.includes('codo');
    const fuera = parts.filter((p) => !p.ok && p.l && (p.l.y >= 0.99 || p.l.y <= 0.01 || p.l.x >= 0.99 || p.l.x <= 0.01));
    const msg = pies || rodillas ? 'No veo tus pies' : manos ? 'No veo tus manos' : 'No te veo completo';
    const hint = fuera.length ? 'Aléjate un paso o apunta el celular más abajo' : 'Ponte de lado y que nada te tape';
    return { ok: false, msg, hint, box, parts };
  }
  if (box.y1 - box.y0 < 0.22) return { ok: false, msg: 'Te veo muy lejos', hint: 'Acércate un paso', box, parts };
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

// Suavizado exponencial simple
export class Ema {
  constructor(alpha = 0.45) { this.a = alpha; this.v = null; }
  push(x, a = this.a) { if (!Number.isFinite(x)) return this.v; this.v = this.v == null ? x : this.v + a * (x - this.v); return this.v; }
  reset() { this.v = null; }
}

const START = 0.12, TURN = 0.15, END = 0.1, MIN_COUNT = 0.5, HOLD = 0.05;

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

    if (this.phase === 'reposo') {
      if (p < START) { this.lastRestT = t; this.baseline = { ...m }; }
      else if (p > TURN + 0.05) {
        this.phase = 'ida';
        this.rep = {
          t0: this.lastRestT ?? t, pMax: p, pFirst: p, tMax: t, tHoldEnd: t, aHoldEnd: a, aMin: a, aMax: a,
          velIdaMax: 0, velVueltaMax: 0, fallas: new Set(), base: this.baseline ?? { ...m },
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
        else if (p < END) {
          r.t1 = t; r.a1 = a;
          this.phase = 'reposo';
          this.lastRestT = t;
          this.rep = null;
          if (r.pMax >= MIN_COUNT) ev.push({ tipo: 'rep', rep: this.finish(r) });
        }
      }
      // Límites en vivo
      if (this.rep) for (const l of this.ex.limites) {
        const v = m[l.medida];
        if (!Number.isFinite(v)) continue;
        const ref = r.base?.[l.medida];
        const bad = (l.max != null && v > l.max) || (l.min != null && v < l.min) ||
          (l.maxCambio != null && Number.isFinite(ref) && Math.abs(v - ref) > l.maxCambio);
        if (bad && !r.fallas.has(l.medida)) { r.fallas.add(l.medida); ev.push({ tipo: 'limite', limite: l, valor: v }); }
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
      out[l.medida] = Number.isFinite(v) && ((l.max != null && v > l.max) || (l.min != null && v < l.min) ||
        (l.maxCambio != null && Number.isFinite(ref) && this.phase !== 'reposo' && Math.abs(v - ref) > l.maxCambio));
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
    if (r.pMax < 1) { fallas.push({ tipo: 'rango', aviso: ex.msgRango, detalle: `Llegaste al ${Math.round(r.pMax * 100)}% del recorrido` }); score -= Math.round(40 * Math.min(1, (1 - r.pMax) / 0.5)); }
    for (const fase of ['ida', 'vuelta']) {
      const min = ex.tempo[fase];
      const dur = fase === 'ida' ? ida : vuelta;
      if (min && dur < min * 0.8) {
        const exc = (fase === 'ida') === (ex.ida === 'excentrica');
        fallas.push({ tipo: 'tempo', fase, aviso: exc ? 'Más lento al bajar' : 'Sube más controlado', detalle: `Tardaste ${dur.toFixed(1)} s; la meta es ${min} s o más` });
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
