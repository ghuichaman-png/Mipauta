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

describe('adherence con vigencia por ítem (historia de la pauta)', () => {
  it('un cambio desde el miércoles no reescribe el lunes: la versión anterior cuenta hasta el martes', () => {
    const versioned: PlanItem[] = [
      { id: 'old', schedule: { kind: 'weekdays', days: [1, 3, 5] }, active_until: '2026-12-08' },
      { id: 'new', schedule: { kind: 'weekdays', days: [3] }, active_from: '2026-12-09' },
    ];
    const completions: Completion[] = [
      { planItemId: 'old', date: '2026-12-07', status: 'hecho' },
      { planItemId: 'new', date: '2026-12-09', status: 'hecho' },
    ];
    // lun 7 (old) + mié 9 (new) = 2 programadas; el viernes ya no está en ninguna versión
    expect(adherence(versioned, completions, start, end)).toEqual({ scheduled: 2, done: 2, rate: 1 });
  });

  it('un ítem agregado a mitad de pauta no cuenta como omitidos los días anteriores', () => {
    const added: PlanItem[] = [{ id: 'x', schedule: sched, active_from: '2026-12-11' }];
    expect(adherence(added, [], start, end)).toEqual({ scheduled: 1, done: 0, rate: 0 });
  });

  it('un registro fuera de la vigencia del ítem no suma', () => {
    const ended: PlanItem[] = [{ id: 'e', schedule: sched, active_until: '2026-12-07' }];
    const completions: Completion[] = [
      { planItemId: 'e', date: '2026-12-07', status: 'hecho' },
      { planItemId: 'e', date: '2026-12-09', status: 'hecho' },
    ];
    expect(adherence(ended, completions, start, end)).toEqual({ scheduled: 1, done: 1, rate: 1 });
  });
});
