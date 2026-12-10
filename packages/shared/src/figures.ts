import type { BODY_REGIONS } from './validation';

/**
 * Siluetas de ejercicio por región corporal (sistema visual "Entrenamiento").
 * Lienzo de 120 × 90; el suelo se dibuja en y = 86. Cada app las dibuja con su propio SVG:
 * extremidades con trazo 8, tronco con trazo 11.5, cabeza círculo r = 8.5, puntas redondas.
 * `motion` es un path SVG para la flecha punteada de trayectoria (color de señal).
 */
export type FigurePoint = readonly [number, number];

export interface FigurePose {
  head: FigurePoint;
  torso: readonly [FigurePoint, FigurePoint];
  limbs: readonly (readonly FigurePoint[])[];
  /** x de una pared de apoyo, si la hay. */
  wall?: number;
  /** Trayectoria del movimiento (path SVG), si aplica. */
  motion?: string;
}

export type BodyRegion = (typeof BODY_REGIONS)[number];

export const FIGURE_VIEWBOX = { width: 120, height: 90, floorY: 86, headRadius: 8.5 } as const;

const standingLegs = [
  [[60, 52], [56, 68], [55, 84], [47, 84]],
  [[60, 52], [64, 68], [65, 84], [73, 84]],
] as const;

export const FIGURES: Record<BodyRegion, FigurePose> = {
  // Sentadilla en la pared: rodillas a 90°.
  Rodilla: {
    wall: 18,
    head: [28, 12],
    torso: [[28, 22], [28, 52]],
    limbs: [[[28, 52], [58, 52], [58, 83], [69, 83]], [[28, 27], [34, 41], [46, 47]]],
    motion: 'M44 38 L44 20',
  },
  // Abducción de hombro de pie.
  Hombro: {
    head: [60, 9],
    torso: [[60, 18], [60, 52]],
    limbs: [...standingLegs, [[60, 24], [78, 17], [95, 10]], [[60, 24], [53, 38], [51, 50]]],
    motion: 'M86 36 Q100 28 99 14',
  },
  // Perro de muestra (cuadrupedia, brazo y pierna opuestos extendidos).
  Lumbar: {
    head: [22, 36],
    torso: [[32, 44], [74, 46]],
    limbs: [[[36, 46], [37, 84]], [[74, 46], [74, 84], [92, 84]], [[74, 46], [112, 41]], [[32, 44], [6, 46]]],
    motion: 'M94 30 Q106 24 116 30',
  },
  // Inclinación lateral de cuello de pie.
  Cervical: {
    head: [67, 11],
    torso: [[60, 22], [60, 52]],
    limbs: [...standingLegs, [[60, 26], [53, 40], [51, 52]], [[60, 26], [67, 40], [69, 52]]],
    motion: 'M76 4 Q88 12 82 26',
  },
  // Puente glúteo.
  Cadera: {
    head: [12, 74],
    torso: [[22, 77], [58, 56]],
    limbs: [[[58, 56], [83, 47], [90, 82], [100, 82]], [[24, 78], [46, 82]]],
    motion: 'M56 78 Q50 66 56 40',
  },
  // Equilibrio en un pie.
  Tobillo: {
    head: [60, 9],
    torso: [[60, 18], [60, 52]],
    limbs: [[[60, 52], [60, 68], [60, 83], [70, 83]], [[60, 52], [77, 57], [75, 73]], [[60, 24], [42, 35]], [[60, 24], [78, 35]]],
    motion: 'M38 60 Q28 52 38 44',
  },
  // Flexión de codo (curl) de pie.
  Codo: {
    head: [60, 9],
    torso: [[60, 18], [60, 52]],
    limbs: [...standingLegs, [[60, 24], [64, 42], [78, 30]], [[60, 24], [53, 38], [51, 50]]],
    motion: 'M86 46 Q94 36 86 24',
  },
  // Extensión de muñeca con antebrazo al frente.
  'Muñeca/Mano': {
    head: [60, 9],
    torso: [[60, 18], [60, 52]],
    limbs: [...standingLegs, [[60, 24], [63, 41], [84, 41], [91, 34]], [[60, 24], [53, 38], [51, 50]]],
    motion: 'M98 46 Q104 38 98 28',
  },
  // Genérica: de pie con brazos arriba.
  Otro: {
    head: [60, 13],
    torso: [[60, 24], [60, 54]],
    limbs: [
      [[60, 54], [56, 69], [55, 84], [47, 84]],
      [[60, 54], [64, 69], [65, 84], [73, 84]],
      [[60, 28], [47, 15], [41, 4]],
      [[60, 28], [73, 15], [79, 4]],
    ],
  },
};

/** Silueta para una región; cae en "Otro" si la región no existe. */
export function figureForRegion(region: string | null | undefined): FigurePose {
  return (region && (FIGURES as Record<string, FigurePose>)[region]) || FIGURES.Otro;
}

/** Puntos de una polilínea en formato del atributo SVG `points`. */
export function figurePoints(points: readonly FigurePoint[]): string {
  return points.map(([x, y]) => `${x},${y}`).join(' ');
}
