import { describe, expect, it } from 'vitest';
import { missingSeries, REASONS, reasonNote } from './cierre';

describe('cierre del ejercicio', () => {
  it('avisa solo si faltan series', () => {
    expect(missingSeries(1, 4)).toBe('Marcaste 1 de 4 series');
    expect(missingSeries(0, 4)).toBe('No marcaste ninguna de las 4 series');
    expect(missingSeries(0, 1)).toBe('No marcaste la serie');
    expect(missingSeries(4, 4)).toBeNull();
    expect(missingSeries(5, 4)).toBeNull();
    expect(missingSeries(0, null)).toBeNull();
  });
  it('el motivo queda legible para el tratante', () => {
    expect(reasonNote(null, '')).toBe('No pude hacerlo');
    expect(reasonNote('No tuve tiempo', 'se ignora')).toBe('No pude: no tuve tiempo');
    expect(reasonNote('Otro motivo', '  me faltó la banda ')).toBe('No pude: me faltó la banda');
    expect(reasonNote('Otro motivo', '')).toBe('No pude: otro motivo');
    for (const r of REASONS) expect(reasonNote(r, 'x'.repeat(260)).length).toBeLessThanOrEqual(280);
  });
});
