/**
 * Pantalla de carga: sentadilla de frente con barra mientras la marca se llena como un líquido.
 * Medidas, colores y tiempos de docs/referencia-carga.html (variante "Final"), sobre un lienzo de 390 × 845.
 * Son funciones puras: las usan la animación (AnimatedSplash, en el hilo de interfaz) y el generador del splash
 * nativo (scripts/make-icons.ts), que dibuja el primer cuadro.
 */
export const STAGE = { width: 390, height: 845 } as const;
export const SPLASH_COLORS = { signal: '#FF5B1F', ink: '#131B34', white: '#FFFFFF' } as const;

/**
 * Android 12+ recorta la imagen del splash nativo a un círculo de 192 dp. La escena completa (marca y figura) se
 * muestra ahí a esta escala, en dp por unidad del lienzo, y la animación parte del mismo tamaño y crece.
 */
export const NATIVE_SPLASH = { size: 192, scale: 0.31 } as const;

/** Tres repeticiones de 0,72 s desde los 0,3 s; "LISTO" a los 2,55 y telón a los 2,85. Todo en segundos. */
export const TIMING = { start: 0.3, rep: 0.72, reps: 3, done: 2.55, end: 2.85, curtain: 0.55, grow: 0.45 } as const;

export const TRACK = { x: 100, y: 663, width: 190, height: 6 } as const;
/** Nivel del líquido: base de las letras y alto que recorre. */
export const WORD = { base: 240, size: 96, left: 36, right: 354 } as const;

const CX = STAGE.width / 2;
const FLOOR = 660;

type P = readonly [number, number];

const clamp = (x: number, a = 0, b = 1) => {
  'worklet';
  return Math.min(b, Math.max(a, x));
};
const lerp = (a: number, b: number, t: number) => {
  'worklet';
  return a + (b - a) * t;
};
export const seg = (t: number, a: number, b: number) => {
  'worklet';
  return clamp((t - a) / (b - a));
};
export const easeInOut = (t: number) => {
  'worklet';
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
};
export const easeBack = (t: number) => {
  'worklet';
  const c = 1.7;
  return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2);
};

/** Una repetición (0..1) → profundidad: 60 % bajando lento, 40 % subiendo rápido. */
export const repDepth = (u: number) => {
  'worklet';
  if (u <= 0 || u >= 1) return 0;
  return u < 0.6 ? easeInOut(u / 0.6) : 1 - easeInOut((u - 0.6) / 0.4);
};

/** Estado de las tres repeticiones que llenan la marca, en el segundo `t`. */
export function cycles(t: number) {
  'worklet';
  let depth = 0;
  let level = 0;
  let splash = 0;
  let done = 0;
  for (let i = 0; i < TIMING.reps; i++) {
    const a = TIMING.start + i * TIMING.rep;
    const u = seg(t, a, a + TIMING.rep);
    depth += repDepth(u);
    level += easeInOut(seg(u, 0.6, 1)) / TIMING.reps;
    const since = t - (a + TIMING.rep);
    if (since >= 0) done = i + 1;
    if (since > 0) splash = Math.max(splash, Math.exp(-since * 4.5));
  }
  return { depth, level: clamp(level), splash, done };
}

const n = (x: number) => {
  'worklet';
  return Math.round(x * 100) / 100;
};
const circle = (c: P, r: number) => {
  'worklet';
  return `M${n(c[0] - r)} ${n(c[1])}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0Z`;
};
/** Extremidad que se afina de `wa` a `wb`, con puntas redondas. */
const capsule = (a: P, b: P, wa: number, wb: number) => {
  'worklet';
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len;
  const ny = dx / len;
  return (
    `M${n(a[0] + nx * wa)} ${n(a[1] + ny * wa)}L${n(b[0] + nx * wb)} ${n(b[1] + ny * wb)}` +
    `L${n(b[0] - nx * wb)} ${n(b[1] - ny * wb)}L${n(a[0] - nx * wa)} ${n(a[1] - ny * wa)}Z${circle(a, wa)}${circle(b, wb)}`
  );
};
const roundRect = (x: number, y: number, w: number, h: number, r: number) => {
  'worklet';
  return (
    `M${n(x + r)} ${n(y)}h${w - 2 * r}a${r} ${r} 0 0 1 ${r} ${r}v${h - 2 * r}a${r} ${r} 0 0 1 ${-r} ${r}` +
    `h${-(w - 2 * r)}a${r} ${r} 0 0 1 ${-r} ${-r}v${-(h - 2 * r)}a${r} ${r} 0 0 1 ${r} ${-r}Z`
  );
};

/**
 * Trazos de la figura y la barra. `depth` 0 = de pie, 1 = abajo; `velocity` = cambio de profundidad por segundo
 * (negativa al subir); `shake` = temblor horizontal del tronco. Las posiciones están medidas: las rodillas van
 * sobre la punta de los pies y el muslo se acorta al bajar.
 */
export function figurePaths(depth: number, velocity: number, shake: number) {
  'worklet';
  const e = easeInOut(clamp(depth));
  const cx = CX + shake;
  const hipY = lerp(512, 588, e);
  const shY = hipY - lerp(100, 82, e);
  const barY = shY - 6;

  let limbs = '';
  let joints = '';
  for (const m of [-1, 1]) {
    const hip: P = [cx + m * 20, hipY];
    const knee: P = [CX + m * lerp(30, 60, e), lerp(588, 572, e)];
    const foot: P = [CX + m * 46, FLOOR];
    const shoulder: P = [cx + m * 38, shY];
    const elbow: P = [cx + m * lerp(60, 62, e), shY + lerp(30, 26, e)];
    const hand: P = [cx + m * 72, barY];
    limbs +=
      capsule(hip, knee, 14, 10) +
      capsule(knee, foot, 10, 7) +
      capsule([foot[0], foot[1] - 4], [foot[0] + m * 12, foot[1] + 2], 7, 8) +
      capsule(shoulder, elbow, 10, 8) +
      capsule(elbow, hand, 8, 6.5) +
      circle(hand, 8);
    joints += circle(knee, 5) + circle(hip, 5) + circle(shoulder, 5) + circle(elbow, 5);
  }
  limbs += capsule([cx, shY - 6], [cx, shY - 24], 8, 8) + circle([cx, shY - 42], 23);

  const waistY = n(lerp(shY, hipY, 0.62));
  const torso =
    `M${n(cx - 48)} ${n(shY - 6)}Q${n(cx)} ${n(shY - 14)} ${n(cx + 48)} ${n(shY - 6)}L${n(cx + 22)} ${waistY}` +
    `L${n(cx + 29)} ${n(hipY + 8)}Q${n(cx)} ${n(hipY + 16)} ${n(cx - 29)} ${n(hipY + 8)}L${n(cx - 22)} ${waistY}Z`;

  // La barra se flecta: los discos se atrasan al cambiar de velocidad.
  const bend = clamp(velocity * 2.4, -8, 8);
  const rod = `M${n(cx - 150)} ${n(barY + bend)}Q${n(cx)} ${n(barY - bend)} ${n(cx + 150)} ${n(barY + bend)}`;
  const plateY = barY + bend * 0.8;
  let plates = '';
  let shine = '';
  for (const m of [-1, 1]) {
    const x = cx + m * 136;
    plates += roundRect(x - 8, plateY - 32, 16, 64, 5) + roundRect(x - m * 16 - 6, plateY - 24, 12, 48, 4);
    shine += roundRect(x - 2, plateY - 24, 4, 48, 2);
  }

  // Líneas de velocidad bajo los discos, solo al subir rápido.
  const lift = clamp(-velocity / 2.2);
  let speed = '';
  for (const m of [-1, 1]) {
    for (const i of [0, 1, 2]) {
      const x = CX + m * (136 + (i - 1) * 9);
      speed += `M${n(x)} ${n(barY + 40 + i * 6)}v${n(26 * lift)}`;
    }
  }

  const rx = n(60 + 30 * e);
  const shadow = `M${n(cx - rx)} ${FLOOR + 4}a${rx} 7 0 1 0 ${2 * rx} 0a${rx} 7 0 1 0 ${-2 * rx} 0Z`;
  return { limbs, torso, joints, rod, plates, shine, speed, speedOpacity: lift * 0.8, shadow };
}

/** Contorno del líquido (se usa como recorte de la marca). `level` 0..1. */
export function liquidPath(level: number, amplitude: number, phase: number) {
  'worklet';
  const top = WORD.base + 3 - (WORD.size * 0.88 + 4) * level;
  const amp = level > 0 && level < 1 ? amplitude : 0;
  const x0 = WORD.left - 20;
  const x1 = WORD.right + 20;
  let d = `M${x0} 400L${x0} ${n(top)}`;
  for (let x = x0; x <= x1; x += 6) d += `L${x} ${n(top + amp * Math.sin(x / 22 + phase))}`;
  return `${d}L${x1} 400Z`;
}
