import { describe, expect, it } from 'vitest';
import { addDaysISO, formatDateTime, formatShortDate, mondayOf } from './dates';

describe('dates', () => {
  it('addDaysISO suma días en calendario', () => {
    expect(addDaysISO('2026-12-01', 28)).toBe('2026-12-29');
    expect(addDaysISO('2026-12-30', 3)).toBe('2027-01-02');
  });
  it('formatShortDate no se desfasa por zona horaria', () => {
    expect(formatShortDate('2026-12-01')).toMatch(/^1 dic/);
  });
  it('mondayOf devuelve el lunes de la semana', () => {
    expect(mondayOf('2026-12-07')).toBe('2026-12-07');
    expect(mondayOf('2026-12-10')).toBe('2026-12-07');
    expect(mondayOf('2026-12-13')).toBe('2026-12-07');
  });
  it('formatDateTime usa la hora de Santiago', () => {
    // 2026-12-07T17:32Z = 14:32 en Santiago (UTC-3, verano)
    expect(formatDateTime('2026-12-07T17:32:00Z')).toMatch(/^7 dic · 14:32$/);
  });
});
