import { describe, expect, it } from 'vitest';
import { adherence } from './adherence';
import type { Completion, PlanItem, Schedule } from './types';

const sched: Schedule = { kind: 'weekdays', days: [1, 3, 5] };
const items: PlanItem[] = [
  { id: 'a', schedule: sched },
  { id: 'b', schedule: sched },
];
const start = '2026-12-07';
const end = '2026-12-13'; // lun, mié, vie => 3 sesiones por ítem

describe('adherence', () => {
  it('2 ítems x 3 sesiones: 6 programadas, 3 hechas, 1 no pude', () => {
    const completions: Completion[] = [
      { planItemId: 'a', date: '2026-12-07', status: 'hecho' },
      { planItemId: 'a', date: '2026-12-09', status: 'hecho' },
      { planItemId: 'b', date: '2026-12-07', status: 'hecho' },
      { planItemId: 'b', date: '2026-12-09', status: 'no_pude' },
    ];
    expect(adherence(items, completions, start, end)).toEqual({ scheduled: 6, done: 3, rate: 0.5 });
  });

  it('registros duplicados del mismo ítem y fecha cuentan una vez', () => {
    const completions: Completion[] = [
      { planItemId: 'a', date: '2026-12-07', status: 'hecho' },
      { planItemId: 'a', date: '2026-12-07', status: 'hecho' },
    ];
    expect(adherence(items, completions, start, end)).toEqual({ scheduled: 6, done: 1, rate: 1 / 6 });
  });

  it('completion en fecha no programada o fuera de rango no suma', () => {
    const completions: Completion[] = [
      { planItemId: 'a', date: '2026-12-08', status: 'hecho' }, // martes
      { planItemId: 'a', date: '2026-12-14', status: 'hecho' }, // fuera de rango (lunes)
      { planItemId: 'a', date: '2026-12-02', status: 'hecho' }, // antes del inicio
    ];
    expect(adherence(items, completions, start, end).done).toBe(0);
  });

  it('completion de un ítem desconocido no suma', () => {
    const completions: Completion[] = [{ planItemId: 'zzz', date: '2026-12-07', status: 'hecho' }];
    expect(adherence(items, completions, start, end).done).toBe(0);
  });

  it('período sin sesiones programadas devuelve rate null (sin NaN)', () => {
    const r = adherence(items, [], '2026-12-10', '2026-12-01');
    expect(r).toEqual({ scheduled: 0, done: 0, rate: null });
    expect(adherence([], [], start, end)).toEqual({ scheduled: 0, done: 0, rate: null });
  });
});
