/**
 * Figura de la pantalla de carga: una persona de perfil que hace una sentadilla.
 * La usan la animación (AnimatedSplash) y el generador del splash nativo (scripts/make-icons.ts): como parten
 * de la misma pose y medida, el paso de la imagen fija a la animación no se nota.
 * Medidas en dp sobre un lienzo de 200 × 200. Ángulos absolutos en grados desde la vertical (positivo = adelante).
 */
export const SPLASH_BOX = 200;
export const SPLASH_COLORS = { signal: '#FF5B1F', ink: '#131B34', far: '#8E3A2A', track: '#C74B23' } as const;

export const FLOOR = { x: 40, y: 157, width: 120, height: 5 } as const;
/** Tobillo cercano; el pie lejano va desplazado hacia adelante. */
export const ANKLE = { x: 96, y: 147 } as const;
export const FAR_OFFSET = 9;
export const FOOT = { back: 7, length: 31, height: 12 } as const;

export const SEG = {
  shank: { length: 37, width: 14 },
  thigh: { length: 39, width: 18 },
  torso: { length: 41, width: 24 },
  upperArm: { length: 25, width: 11 },
  forearm: { length: 24, width: 10 },
} as const;
export const HEAD = { distance: 27, radius: 12.5 } as const;

export type Pose = { shank: number; thigh: number; torso: number; upperArm: number; forearm: number };
/** Abajo: muslo casi horizontal, brazos al frente. Es también la imagen fija. */
export const DOWN: Pose = { shank: 27, thigh: -76, torso: 30, upperArm: 98, forearm: 86 };
/** Arriba: de pie, brazos sobre la cabeza. */
export const UP: Pose = { shank: 1, thigh: -2, torso: 1, upperArm: 24, forearm: 10 };
