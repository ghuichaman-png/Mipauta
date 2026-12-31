import type { PatientClinicalInput, Schedule } from '@app/shared';
import { describe, expect, it } from 'vitest';
import { buildReport, dominantZone, toCsv, type ReportInput } from './reports';

const TODAY = '2026-12-10';
const NOW = new Date('2026-12-10T15:00:00Z');
const daily: Schedule = { kind: 'weekdays', days: [0, 1, 2, 3, 4, 5, 6] };
const wed: Schedule = { kind: 'weekdays', days: [3] };

type C = PatientClinicalInput['completions'][number];
const c = (id: string, item: string, date: string, pain: number | null = null): C => ({
  id,
  planItemId: item,
  date,
  status: 'hecho',
  pain,
  createdAt: `${date}T14:00:00Z`,
  note: null,
  sensations: [],
});

// P1: diario desde 12-01 (10 programadas hasta hoy), 5 hechas. P2: solo miércoles (2 programadas), 2 hechas.
const p1: ReportInput = {
  code: 'TRX-0001',
  ownerId: 'o1',
  zone: 'Rodilla',
  input: {
    patientId: 'p1',
    active: true,
    deviceLinkedAt: '2026-12-01T12:00:00Z',
    plan: { start: '2026-12-01', end: '2026-12-31', items: [{ id: 'i1', schedule: daily }] },
    completions: ['01', '02', '03', '04', '05'].map((d) => c(`c1-${d}`, 'i1', `2026-12-${d}`, d === '01' ? 4 : d === '02' ? 2 : null)),
  },
};
const p2: ReportInput = {
  code: 'TRX-0002',
  ownerId: 'o1',
  zone: 'Rodilla',
  input: {
    patientId: 'p2',
    active: true,
    deviceLinkedAt: '2026-12-01T12:00:00Z',
    plan: { start: '2026-12-01', end: '2026-12-31', items: [{ id: 'i2', schedule: wed }] },
    completions: [c('c2-a', 'i2', '2026-12-02'), c('c2-b', 'i2', '2026-12-09', 6)],
  },
};
const p3: ReportInput = {
  code: 'TRX-0003',
  ownerId: 'o2',
  zone: null,
  input: { patientId: 'p3', active: true, deviceLinkedAt: null, plan: null, completions: [] },
};
const p4: ReportInput = {
  code: 'TRX-0004',
  ownerId: 'o2',
  zone: null,
  input: { patientId: 'p4', active: false, deviceLinkedAt: null, plan: null, completions: [] },
};
const owners = new Map([
  ['o1', 'Ana'],
  ['o2', 'Beto'],
]);

describe('buildReport', () => {
  const r = buildReport([p1, p2, p3, p4], owners, TODAY, 2, { now: NOW, reviewed: new Set() });

  it('período de N semanas terminando hoy', () => {
    expect(r.period).toEqual({ start: '2026-11-27', end: TODAY, weeks: 2 });
  });

  it('KPIs: excluye inactivos; adherencia ponderada por sesiones programadas; sin sesiones excluido', () => {
    expect(r.kpis.activePatients).toBe(3);
    expect(r.kpis.linkedPct).toBe(67);
    expect(r.kpis.adherenceDone).toBe(7);
    expect(r.kpis.adherenceScheduled).toBe(12);
    expect(r.kpis.adherenceRate).toBeCloseTo(7 / 12, 5); // no el promedio simple (0.75)
    expect(r.kpis.optimaPct).toBe(50); // P2 óptima, P1 baja; P3 sin sesiones no cuenta
    expect(r.kpis.painAvg).toBe(4);
    expect(r.kpis.openAlerts).toBe(2); // dolor 6 de P2 + sin registro de P1
  });

  it('alertas revisadas no cuentan', () => {
    const rv = buildReport([p1, p2, p3], owners, TODAY, 2, { now: NOW, reviewed: new Set(['dolor:c2-b']) });
    expect(rv.kpis.openAlerts).toBe(1);
  });

  it('semanas del período: 2 baldes de 7 días', () => {
    expect(r.weekly).toHaveLength(2);
    expect(r.weekly[0]).toMatchObject({ start: '2026-11-27', end: '2026-12-03', scheduled: 4, done: 4, rate: 1 });
    expect(r.weekly[1]).toMatchObject({ start: '2026-12-04', end: '2026-12-10', scheduled: 8, done: 3, rate: 0.375 });
  });

  it('agrupa por tratante', () => {
    expect(r.byOwner.map((g) => g.name)).toEqual(['Ana', 'Beto']);
    expect(r.byOwner[0]).toMatchObject({ patients: 2, done: 7, scheduled: 12, painAvg: 4, openAlerts: 2 });
    expect(r.byOwner[1]).toMatchObject({ patients: 1, rate: null, painAvg: null, openAlerts: 0 });
  });

  it('agrupa por zona ("Sin pauta" sin zona)', () => {
    expect(r.byZone.map((g) => [g.name, g.patients])).toEqual([
      ['Rodilla', 2],
      ['Sin pauta', 1],
    ]);
  });

  it('filas por paciente ordenadas por código, sin dados de alta sin sesiones', () => {
    expect(r.rows.map((x) => x.code)).toEqual(['TRX-0001', 'TRX-0002', 'TRX-0003']);
    expect(r.rows[0]).toEqual({ code: 'TRX-0001', zone: 'Rodilla', protocol: 'Sin protocolo', owner: 'Ana', ratePct: 50, done: 5, scheduled: 10, painAvg: 3, linked: true, discharged: false });
    expect(r.rows[2]).toMatchObject({ ratePct: null, linked: false, zone: 'Sin pauta' });
  });
});

describe('dominantZone', () => {
  it('la región más frecuente; empate alfabético; sin regiones -> null', () => {
    expect(dominantZone(['Rodilla', 'Hombro', 'Rodilla', null])).toBe('Rodilla');
    expect(dominantZone(['Rodilla', 'Hombro'])).toBe('Hombro');
    expect(dominantZone([null])).toBeNull();
    expect(dominantZone([])).toBeNull();
  });
});

describe('toCsv', () => {
  it('separador ;, BOM, CRLF, comillas y protección contra fórmulas', () => {
    const csv = toCsv([['a', 'b;c', '=1+1'], ['x"y', null, 3]]);
    expect(csv.startsWith('\uFEFF')).toBe(true);
    expect(csv).toBe('\uFEFFa;"b;c";\'=1+1\r\n"x""y";;3\r\n');
  });
});

describe('historia en reportes', () => {
  it('un dado de alta con sesiones en el período suma a la adherencia y a su tratante, pero no a "pacientes activos"', () => {
    const gone: ReportInput = {
      code: 'TRX-0009',
      ownerId: 'o1',
      zone: 'Rodilla',
      input: {
        patientId: 'p9',
        active: false,
        deviceLinkedAt: null,
        plan: { start: '2026-12-01', end: '2026-12-04', items: [{ id: 'i9', schedule: daily, active_from: '2026-12-01', active_until: '2026-12-04' }] },
        completions: [c('c9', 'i9', '2026-12-01')],
      },
    };
    const silent: ReportInput = { ...gone, code: 'TRX-0010', input: { ...gone.input, patientId: 'p10', plan: null, completions: [] } };
    const r = buildReport([gone, silent], new Map([['o1', 'Kine A']]), TODAY, 4, { now: NOW, reviewed: new Set() });
    expect(r.kpis.activePatients).toBe(0);
    expect(r.kpis.adherenceScheduled).toBe(4);
    expect(r.kpis.adherenceDone).toBe(1);
    expect(r.rows.map((x) => [x.code, x.discharged])).toEqual([['TRX-0009', true]]);
  });
});

describe('reportes por protocolo', () => {
  it('agrupa por el protocolo de cada paciente; sin protocolo va aparte', () => {
    const withProtocol = { ...p1, protocol: 'Rodilla post LCA' };
    const r = buildReport([withProtocol, p2], owners, TODAY, 4, { now: NOW, reviewed: new Set() });
    expect(r.byProtocol.map((g) => [g.name, g.patients])).toEqual([
      ['Rodilla post LCA', 1],
      ['Sin protocolo', 1],
    ]);
    expect(r.rows.find((x) => x.code === 'TRX-0001')!.protocol).toBe('Rodilla post LCA');
  });

  it('cada sesión cuenta para el protocolo de su pauta: quien cambió de fase aparece en ambos', () => {
    const switched: ReportInput = {
      code: 'TRX-0005',
      ownerId: 'o1',
      zone: 'Rodilla',
      protocol: 'LCA fase 2',
      protocolByItem: new Map([
        ['a', 'LCA fase 1'],
        ['b', 'LCA fase 2'],
      ]),
      input: {
        patientId: 'p5',
        active: true,
        deviceLinkedAt: '2026-12-01T12:00:00Z',
        plan: {
          start: '2026-12-01',
          end: '2026-12-31',
          items: [
            { id: 'a', schedule: daily, active_until: '2026-12-05' },
            { id: 'b', schedule: daily, active_from: '2026-12-06' },
          ],
        },
        completions: [c('x1', 'a', '2026-12-01', 5), c('x2', 'a', '2026-12-02'), c('x3', 'b', '2026-12-07', 2)],
      },
    };
    const r = buildReport([switched], owners, TODAY, 4, { now: NOW, reviewed: new Set() });
    expect(r.byProtocol.map((g) => [g.name, g.patients, g.done, g.scheduled, g.painAvg])).toEqual([
      ['LCA fase 1', 1, 2, 5, 5],
      ['LCA fase 2', 1, 1, 5, 2],
    ]);
    // La fila y los totales no cambian: 3 de 10.
    expect(r.rows[0]).toMatchObject({ protocol: 'LCA fase 2', done: 3, scheduled: 10 });
  });
});
