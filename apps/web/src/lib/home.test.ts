import type { ClinicalAlert, PatientClinicalInput } from '@app/shared';
import { describe, expect, it } from 'vitest';
import { buildHomeSummary, regionFromCondition } from './home';

const TODAY = '2026-12-10'; // jueves
const DAILY = { kind: 'weekdays' as const, days: [0, 1, 2, 3, 4, 5, 6] as const };

function patient(id: string, doneDays: string[], opts: { linked?: boolean; active?: boolean } = {}): PatientClinicalInput {
  return {
    patientId: id,
    active: opts.active ?? true,
    deviceLinkedAt: opts.linked === false ? null : '2026-11-01T10:00:00Z',
    plan: { start: '2026-12-01', end: '2027-01-31', items: [{ id: `${id}-i`, schedule: { ...DAILY, days: [...DAILY.days] } }] },
    completions: doneDays.map((date, n) => ({
      id: `${id}-c${n}`,
      planItemId: `${id}-i`,
      date,
      status: 'hecho' as const,
      pain: 2,
      createdAt: `${date}T20:00:00Z`,
      note: null,
      sensations: [],
    })),
  };
}

const days = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => `2026-12-${String(from + i).padStart(2, '0')}`);

describe('buildHomeSummary', () => {
  it('cuenta activos, registros de hoy, sin vincular y adherencia del grupo', () => {
    const s = buildHomeSummary(
      [patient('a', days(1, 10)), patient('b', days(1, 5), { linked: false }), patient('c', [], { active: false })],
      [],
      TODAY,
    );
    expect(s.activePatients).toBe(2);
    expect(s.loggedToday).toBe(1);
    expect(s.unlinked).toBe(1);
    expect(s.ratePct).not.toBeNull();
    expect(s.openAlerts).toBe(0);
    expect(s.unlinkedIds).toEqual(['b']);
    expect(s.groupDays).toHaveLength(14);
    expect(s.groupDays.at(-1)).toEqual({ date: TODAY, scheduled: 2, done: 1 });
  });

  it('ordena dolor > sin registro > adherencia baja y omite a quienes están al día', () => {
    const pain: ClinicalAlert = {
      kind: 'dolor', key: 'k1', patientId: 'p', completionId: 'x', planItemId: 'p-i', date: TODAY, pain: 8,
      severity: 'aguda', note: null, sensations: [],
    };
    const gap: ClinicalAlert = { kind: 'sin_registro', key: 'k2', patientId: 'g', lastActivity: '2026-12-06', hoursWithout: 100 };
    const s = buildHomeSummary(
      [patient('ok', days(1, 10)), patient('low', days(1, 2)), patient('g', days(1, 6)), patient('p', days(1, 10))],
      [gap, pain],
      TODAY,
    );
    expect(s.attention.map((r) => r.patientId)).toEqual(['p', 'g', 'low']);
    expect(s.attention[0].reason).toEqual({ tone: 'error', label: 'EVA 8' });
    expect(s.attention[2].reason.label).toBe('Adherencia baja');
    expect(s.openAlerts).toBe(2);
  });

  it('respeta el límite de filas', () => {
    const many = Array.from({ length: 9 }, (_, i) => patient(`l${i}`, []));
    const s = buildHomeSummary(many, [], TODAY, 4);
    expect(s.attention).toHaveLength(4);
    expect(s.attentionTotal).toBe(9);
  });
});

describe('regionFromCondition', () => {
  it('toma la región antes del guion', () => {
    expect(regionFromCondition('Rodilla – post LCA')).toBe('Rodilla');
    expect(regionFromCondition('Muñeca/Mano - fractura')).toBe('Muñeca/Mano');
    expect(regionFromCondition('Esguince')).toBe('Esguince');
  });
});
