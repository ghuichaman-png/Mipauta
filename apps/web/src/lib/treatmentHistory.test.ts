import type { Completion, Schedule } from '@app/shared';
import { describe, expect, it } from 'vitest';
import { phaseSummaries, treatmentWeeks, type HistoryItem, type HistoryPlan } from './treatmentHistory';

const daily: Schedule = { kind: 'weekdays', days: [0, 1, 2, 3, 4, 5, 6] };
const TODAY = '2026-12-16';
// Pauta 1: 1–7 dic; pauta 2: desde el 8, con un cambio de versión el 14; pauta 3 futura.
const plans: HistoryPlan[] = [
  { id: 'p2', start_date: '2026-12-08', end_date: '2026-12-31' },
  { id: 'p1', start_date: '2026-12-01', end_date: '2026-12-07' },
  { id: 'p3', start_date: '2027-01-01', end_date: '2027-01-31' },
];
const items: HistoryItem[] = [
  { id: 'a', plan_id: 'p1', schedule: daily, active_from: null, active_until: null },
  { id: 'b', plan_id: 'p2', schedule: daily, active_from: null, active_until: '2026-12-13' },
  { id: 'b2', plan_id: 'p2', schedule: daily, active_from: '2026-12-14', active_until: null },
  { id: 'c', plan_id: 'p3', schedule: daily, active_from: null, active_until: null },
];
const done = (id: string, date: string, pain: number | null = null): Completion => ({ planItemId: id, date, status: 'hecho', pain });
const completions = [done('a', '2026-12-01', 4), done('a', '2026-12-02'), done('b', '2026-12-08', 2), done('b2', '2026-12-15')];

describe('phaseSummaries', () => {
  const phases = phaseSummaries(plans, items, completions, TODAY);
  it('una fila por pauta en orden de inicio, con su estado', () => {
    expect(phases.map((p) => [p.label, p.id, p.status])).toEqual([
      ['Pauta 1', 'p1', 'terminada'],
      ['Pauta 2', 'p2', 'vigente'],
      ['Pauta 3', 'p3', 'programada'],
    ]);
  });
  it('la pauta terminada conserva su adherencia y EVA', () => {
    expect(phases[0]).toMatchObject({ scheduled: 7, done: 2, painAvg: 4 });
  });
  it('la vigente cuenta ambas versiones del ejercicio hasta hoy, sin duplicar días', () => {
    expect(phases[1]).toMatchObject({ scheduled: 9, done: 2 }); // 8 al 16 dic
  });
  it('la programada no tiene cifras', () => {
    expect(phases[2]).toMatchObject({ scheduled: 0, rate: null });
  });
});

describe('treatmentWeeks', () => {
  it('semanas desde el inicio hasta hoy, con corte donde empieza otra pauta', () => {
    const w = treatmentWeeks(plans, items, completions, '2026-12-01', TODAY);
    expect(w.map((x) => [x.week, x.scheduled, x.done, x.newPlan])).toEqual([
      [1, 7, 2, false],
      [2, 7, 1, true],
      [3, 2, 1, false],
    ]);
  });
  it('limita a las últimas semanas pedidas', () => {
    expect(treatmentWeeks(plans, items, completions, '2026-12-01', TODAY, 2).map((x) => x.week)).toEqual([2, 3]);
  });
});
