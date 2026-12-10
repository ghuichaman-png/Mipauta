import { describe, expect, it } from 'vitest';
import { doseParts } from './dose';

describe('doseParts', () => {
  it('series por repeticiones y pausa', () => {
    expect(doseParts({ sets: 3, reps: 10, hold_seconds: 45 })).toEqual({ big: '3×10', small: '45 s de pausa' });
  });
  it('series por segundos', () => {
    expect(doseParts({ sets: 3, duration_seconds: 30 })).toEqual({ big: '3×30s', small: null });
  });
  it('isométrico: series por segundos sostenidos, sin pausa aparte', () => {
    expect(doseParts({ sets: 3, hold_seconds: 30 })).toEqual({ big: '3×30s', small: null });
  });
  it('casos parciales', () => {
    expect(doseParts({ sets: 1 }).big).toBe('1 serie');
    expect(doseParts({ reps: 12 }).big).toBe('12 reps');
    expect(doseParts({ hold_seconds: 20 })).toEqual({ big: '20s', small: null });
    expect(doseParts({}).big).toBe('—');
  });
});
