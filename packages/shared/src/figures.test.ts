import { describe, expect, it } from 'vitest';
import { FIGURE_VIEWBOX, FIGURES, figurePoints, figureForRegion } from './figures';
import { BODY_REGIONS } from './validation';

describe('figuras por región', () => {
  it('hay una silueta para cada región', () => {
    for (const r of BODY_REGIONS) expect(FIGURES[r]).toBeDefined();
  });

  it('todos los puntos caen dentro del lienzo', () => {
    const { width, height, headRadius } = FIGURE_VIEWBOX;
    for (const pose of Object.values(FIGURES)) {
      const pts = [...pose.torso, ...pose.limbs.flat()];
      for (const [x, y] of pts) {
        expect(x).toBeGreaterThanOrEqual(0);
        expect(x).toBeLessThanOrEqual(width);
        expect(y).toBeGreaterThanOrEqual(0);
        expect(y).toBeLessThanOrEqual(height);
      }
      const [hx, hy] = pose.head;
      expect(hx - headRadius).toBeGreaterThanOrEqual(0);
      expect(hy - headRadius).toBeGreaterThanOrEqual(0);
    }
  });

  it('región desconocida o vacía usa "Otro"', () => {
    expect(figureForRegion('Pie')).toBe(FIGURES.Otro);
    expect(figureForRegion(null)).toBe(FIGURES.Otro);
    expect(figureForRegion('Cadera')).toBe(FIGURES.Cadera);
  });

  it('figurePoints arma el atributo points', () => {
    expect(figurePoints([[1, 2], [3, 4]])).toBe('1,2 3,4');
  });
});
