import { describe, expect, it } from 'vitest';
import type { Schedule } from '@app/shared';
import { buildClinicalInputs, listStatus } from './clinicalData';

const TODAY = '2026-12-10'; // jueves
const NOW = new Date('2026-12-10T15:00:00Z');
const sched: Schedule = { kind: 'weekdays', days: [1, 3, 5] };

const rows = {
  patients: [
    { id: 'p1', active: true },
    { id: 'p2', active: true },
    { id: 'p3', active: false },
  ],
  plans: [
    { id: 'pl1', patient_id: 'p1', start_date: '2026-12-01', end_date: '2026-12-31' },
    { id: 'pl2', patient_id: 'p2', start_date: '2026-12-01', end_date: '2026-12-31' },
    { id: 'old', patient_id: 'p2', start_date: '2026-10-01', end_date: '2026-10-31' },
  ],
  items: [
    { id: 'i1', plan_id: 'pl1', schedule: sched },
    { id: 'i2', plan_id: 'pl2', schedule: sched },
    { id: 'iold', plan_id: 'old', schedule: sched },
  ],
  completions: [
    { id: 'c1', plan_item_id: 'i1', session_date: '2026-12-07', status: 'hecho', pain: 7, note: 'duele', sensations: ['inestabilidad'], created_at: '2026-12-07T14:00:00Z' },
    { id: 'c2', plan_item_id: 'i1', session_date: '2026-12-09', status: 'hecho', pain: 2, note: null, sensations: null, created_at: '2026-12-09T14:00:00Z' },
  ],
  devices: [{ patient_id: 'p1', linked_at: '2026-12-01T12:00:00Z', active: true }],
};

describe('buildClinicalInputs', () => {
  const inputs = buildClinicalInputs(rows, TODAY);

  it('arma un input por paciente con su pauta vigente y sus registros', () => {
    expect(inputs).toHaveLength(3);
    const p1 = inputs.find((i) => i.patientId === 'p1')!;
    expect(p1.plan).toEqual({
      start: '2026-12-01',
      end: '2026-12-31',
      items: [{ id: 'i1', schedule: sched, active_from: '2026-12-01', active_until: '2026-12-31' }],
    });
    expect(p1.currentPlan).toEqual({ start: '2026-12-01', end: '2026-12-31' });
    expect(p1.deviceLinkedAt).toBe('2026-12-01T12:00:00Z');
    expect(p1.completions.map((c) => [c.id, c.planItemId, c.date, c.sensations])).toEqual([
      ['c1', 'i1', '2026-12-07', ['inestabilidad']],
      ['c2', 'i1', '2026-12-09', []],
    ]);
  });

  it('p2 usa su pauta vigente (no la vencida), sin dispositivo y sin registros', () => {
    const p2 = inputs.find((i) => i.patientId === 'p2')!;
    expect(p2.plan!.items.map((i) => i.id)).toEqual(['i2']);
    expect(p2.deviceLinkedAt).toBeNull();
    expect(p2.completions).toEqual([]);
  });

  it('reúne las pautas de la ventana: la anterior sigue contando y cada ítem queda acotado a su pauta', () => {
    const two = buildClinicalInputs(
      {
        patients: [{ id: 'p', active: true }],
        plans: [
          { id: 'a', patient_id: 'p', start_date: '2026-11-23', end_date: '2026-12-02' },
          { id: 'b', patient_id: 'p', start_date: '2026-12-07', end_date: '2026-12-31' },
        ],
        items: [
          { id: 'ia', plan_id: 'a', schedule: sched },
          { id: 'ib', plan_id: 'b', schedule: sched, active_from: '2026-12-09', active_until: null },
        ],
        completions: [
          { id: 'c', plan_item_id: 'ia', session_date: '2026-11-30', status: 'hecho', pain: 3, created_at: '2026-11-30T12:00:00Z' },
        ],
        devices: [],
      },
      TODAY,
    )[0]!;
    expect(two.plan!.start).toBe('2026-11-23');
    expect(two.plan!.items.map((i) => [i.id, i.active_from, i.active_until])).toEqual([
      ['ia', '2026-11-23', '2026-12-02'],
      ['ib', '2026-12-09', '2026-12-31'],
    ]);
    expect(two.currentPlan).toEqual({ start: '2026-12-07', end: '2026-12-31' });
    expect(two.completions.map((c) => c.id)).toEqual(['c']);
  });

  it('sin pauta vigente: currentPlan null, pero la historia reciente sigue ahí', () => {
    const ended = buildClinicalInputs(
      {
        patients: [{ id: 'p', active: true }],
        plans: [{ id: 'a', patient_id: 'p', start_date: '2026-11-23', end_date: '2026-12-02' }],
        items: [{ id: 'ia', plan_id: 'a', schedule: sched }],
        completions: [],
        devices: [],
      },
      TODAY,
    )[0]!;
    expect(ended.currentPlan).toBeNull();
    expect(ended.plan!.items).toHaveLength(1);
  });

  it('respeta active del paciente', () => {
    expect(inputs.find((i) => i.patientId === 'p3')!.active).toBe(false);
  });
});

describe('listStatus', () => {
  const inputs = buildClinicalInputs(rows, TODAY);
  const p1 = inputs.find((i) => i.patientId === 'p1')!;
  const p2 = inputs.find((i) => i.patientId === 'p2')!;

  it('alerta de dolor abierta tiene prioridad: "EVA 7"', () => {
    const s = listStatus(p1, new Set(), TODAY, NOW);
    expect(s.badge).toEqual({ tone: 'error', label: 'EVA 7' });
    expect(s.ratePct).toBe(50); // sesiones: mié 2, vie 4, lun 7, mié 9 -> 2 de 4
  });

  it('revisada: pasa a "Al día" con racha', () => {
    const s = listStatus(p1, new Set(['dolor:c1']), TODAY, NOW);
    expect(s.badge.label).toBe('Al día');
    expect(s.badge.tone).toBe('success');
  });

  it('sin vincular: badge neutro "Sin vincular" y sin %', () => {
    const s = listStatus(p2, new Set(), TODAY, NOW);
    expect(s.badge).toEqual({ tone: 'neutral', label: 'Sin vincular' });
  });
});
