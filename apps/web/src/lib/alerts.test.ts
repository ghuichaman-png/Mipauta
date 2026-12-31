import type { ClinicalAlert, PatientClinicalInput } from '@app/shared';
import { describe, expect, it } from 'vitest';
import { countAlerts, filterAlerts, parseAlertFilter, sortAlerts, splitAlerts } from './alerts';

const dolor = (id: string, date: string, pain: number): ClinicalAlert => ({
  kind: 'dolor',
  key: `dolor:${id}`,
  patientId: 'p',
  completionId: id,
  planItemId: 'i',
  date,
  pain,
  severity: pain >= 7 ? 'aguda' : 'alta',
  note: null,
  sensations: [],
});
const gap = (pid: string, last: string): ClinicalAlert => ({
  kind: 'sin_registro',
  key: `sin_registro:${pid}:${last.slice(0, 10)}`,
  patientId: pid,
  lastActivity: last,
  hoursWithout: 60,
});

describe('sortAlerts', () => {
  it('dolor agudo primero, luego por fecha descendente', () => {
    const a = dolor('a', '2026-12-08', 6);
    const b = dolor('b', '2026-12-05', 8);
    const c = gap('p2', '2026-12-07T10:00:00Z');
    const d = dolor('d', '2026-12-09', 6);
    expect(sortAlerts([a, b, c, d]).map((x) => x.key)).toEqual(['dolor:b', 'dolor:d', 'dolor:a', c.key]);
  });
  it('no muta la entrada', () => {
    const list = [dolor('a', '2026-12-01', 6), dolor('b', '2026-12-02', 6)];
    sortAlerts(list);
    expect(list[0]!.key).toBe('dolor:a');
  });
});

describe('filterAlerts / countAlerts / parseAlertFilter', () => {
  const list = [dolor('a', '2026-12-08', 6), gap('p2', '2026-12-07T10:00:00Z'), dolor('b', '2026-12-09', 7)];
  it('filtra por tipo', () => {
    expect(filterAlerts(list, 'todas')).toHaveLength(3);
    expect(filterAlerts(list, 'dolor')).toHaveLength(2);
    expect(filterAlerts(list, 'sin_registro')).toHaveLength(1);
  });
  it('cuenta', () => {
    expect(countAlerts(list)).toEqual({ todas: 3, dolor: 2, dolor_alza: 0, sin_registro: 1, adherencia_baja: 0 });
  });
  it('parsea el query param con fallback a todas', () => {
    expect(parseAlertFilter('dolor')).toBe('dolor');
    expect(parseAlertFilter('adherencia_baja')).toBe('adherencia_baja');
    expect(parseAlertFilter('sin_registro')).toBe('sin_registro');
    expect(parseAlertFilter('x')).toBe('todas');
    expect(parseAlertFilter(undefined)).toBe('todas');
  });
});

describe('splitAlerts', () => {
  const input: PatientClinicalInput = {
    patientId: 'p',
    active: true,
    deviceLinkedAt: '2026-12-01T12:00:00Z',
    plan: { start: '2026-12-01', end: '2026-12-31', items: [] },
    completions: [
      { id: 'c1', planItemId: 'i', date: '2026-12-09', status: 'hecho', pain: 7, createdAt: '2026-12-09T14:00:00Z', note: null, sensations: [] },
      { id: 'c2', planItemId: 'i', date: '2026-12-08', status: 'hecho', pain: 6, createdAt: '2026-12-08T14:00:00Z', note: null, sensations: [] },
    ],
  };
  it('separa abiertas de revisadas; una revisada no reaparece', () => {
    const r = splitAlerts([input], new Set(['dolor:c2']), new Date('2026-12-10T15:00:00Z'), '2026-12-10');
    expect(r.open.map((a) => a.key)).toEqual(['dolor:c1']);
    expect(r.reviewed.map((a) => a.key)).toEqual(['dolor:c2']);
  });
});
