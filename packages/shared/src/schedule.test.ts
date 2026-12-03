import { describe, expect, it } from 'vitest';
import { scheduledDates } from './schedule';

describe('scheduledDates', () => {
  it('devuelve las fechas de los días indicados dentro del rango', () => {
    expect(scheduledDates({ kind: 'weekdays', days: [1, 3, 5] }, '2026-12-07', '2026-12-13')).toEqual([
      '2026-12-07',
      '2026-12-09',
      '2026-12-11',
    ]);
  });

  it('devuelve [] si el fin es anterior al inicio', () => {
    expect(scheduledDates({ kind: 'weekdays', days: [1, 3, 5] }, '2026-12-10', '2026-12-01')).toEqual([]);
  });

  it('devuelve [] si no hay días', () => {
    expect(scheduledDates({ kind: 'weekdays', days: [] }, '2026-12-01', '2026-12-31')).toEqual([]);
  });

  it('incluye inicio y fin, y cruza meses y años', () => {
    expect(scheduledDates({ kind: 'weekdays', days: [4] }, '2026-12-31', '2027-01-07')).toEqual([
      '2026-12-31',
      '2027-01-07',
    ]);
  });

  it('no repite fechas si days tiene duplicados', () => {
    expect(scheduledDates({ kind: 'weekdays', days: [1, 1] }, '2026-12-07', '2026-12-07')).toEqual(['2026-12-07']);
  });
});
