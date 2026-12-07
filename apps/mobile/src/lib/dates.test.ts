import { describe, expect, it } from 'vitest';
import { addDays, formatLongDate, formatRange, mondayOf, todayCL } from './dates';

describe('todayCL', () => {
  it('usa la fecha de Santiago, no la UTC', () => {
    // 02:30 UTC del 8 dic = 23:30 del 7 dic en Santiago (UTC-3 en verano)
    expect(todayCL(new Date('2026-12-08T02:30:00Z'))).toBe('2026-12-07');
    expect(todayCL(new Date('2026-12-07T15:00:00Z'))).toBe('2026-12-07');
  });
});

describe('fechas', () => {
  it('formatLongDate: "Lunes, 7 dic"', () => {
    expect(formatLongDate('2026-12-07')).toBe('Lunes, 7 dic');
    expect(formatLongDate('2027-01-01')).toBe('Viernes, 1 ene');
  });
  it('mondayOf devuelve el lunes de la semana (domingo pertenece a la semana anterior)', () => {
    expect(mondayOf('2026-12-09')).toBe('2026-12-07');
    expect(mondayOf('2026-12-07')).toBe('2026-12-07');
    expect(mondayOf('2026-12-13')).toBe('2026-12-07');
    expect(mondayOf('2026-12-14')).toBe('2026-12-14');
  });
  it('addDays cruza mes y año', () => {
    expect(addDays('2026-12-30', 3)).toBe('2027-01-02');
    expect(addDays('2026-12-10', -7)).toBe('2026-12-03');
  });
  it('formatRange', () => {
    expect(formatRange('2026-11-30', '2026-12-06')).toBe('30 nov – 6 dic');
  });
});
