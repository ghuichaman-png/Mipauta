import { describe, expect, it } from 'vitest';
import { addDaysISO, formatShortDate } from './dates';

describe('dates', () => {
  it('addDaysISO suma días en calendario', () => {
    expect(addDaysISO('2026-12-01', 28)).toBe('2026-12-29');
    expect(addDaysISO('2026-12-30', 3)).toBe('2027-01-02');
  });
  it('formatShortDate no se desfasa por zona horaria', () => {
    expect(formatShortDate('2026-12-01')).toMatch(/^1 dic/);
  });
});
