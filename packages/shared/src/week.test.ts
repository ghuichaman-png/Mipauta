import { describe, expect, it } from 'vitest';
import { formatDays, formatDose, treatmentWeek } from './week';

describe('formatDose', () => {
  it('series, reps y pausa', () => {
    expect(formatDose({ sets: 3, reps: 12, hold_seconds: 3 })).toBe('3 series · 12 reps · 3s pausa');
  });
  it('omite lo vacío y usa singular', () => {
    expect(formatDose({ sets: 1, reps: null, duration_seconds: 30, hold_seconds: 0 })).toBe('1 serie · 30s');
    expect(formatDose({})).toBe('—');
  });
});

describe('formatDays', () => {
  it('abrevia y ordena de lunes a domingo', () => {
    expect(formatDays([5, 1, 3])).toBe('Lun · Mié · Vie');
    expect(formatDays([0, 6])).toBe('Sáb · Dom');
  });
  it('7 días es Diario', () => {
    expect(formatDays([0, 1, 2, 3, 4, 5, 6])).toBe('Diario');
  });
});

describe('treatmentWeek', () => {
  it('semana 1-based', () => {
    expect(treatmentWeek('2026-12-01', '2026-12-01')).toBe(1);
    expect(treatmentWeek('2026-12-01', '2026-12-07')).toBe(1);
    expect(treatmentWeek('2026-12-01', '2026-12-08')).toBe(2);
  });
  it('null si aún no empieza', () => {
    expect(treatmentWeek('2026-12-10', '2026-12-09')).toBeNull();
  });
});
