import { describe, expect, it } from 'vitest';
import {
  adherenceLevel,
  adherenceWindow,
  formatHoursWithout,
  painAverage,
  patientAlerts,
  patientSummary,
  type PatientClinicalInput,
} from './clinical';
import type { PlanItem } from './types';

// 2026-12-01 es martes; 2026-12-10 jueves. Pauta L-M-V (1,3,5).
const ITEM: PlanItem = { id: 'i1', schedule: { kind: 'weekdays', days: [1, 3, 5] } };
const TODAY = '2026-12-10';
const NOW = new Date('2026-12-10T15:00:00Z');

type C = PatientClinicalInput['completions'][number];
const comp = (id: string, date: string, extra: Partial<C> = {}): C => ({
  id,
  planItemId: 'i1',
  date,
  status: 'hecho',
  pain: null,
  createdAt: `${date}T14:00:00Z`,
  note: null,
  sensations: [],
  ...extra,
});

const base = (over: Partial<PatientClinicalInput> = {}): PatientClinicalInput => ({
  patientId: 'p1',
  active: true,
  deviceLinkedAt: '2026-12-01T12:00:00Z',
  plan: { start: '2026-12-01', end: '2026-12-31', items: [ITEM] },
  completions: [],
  ...over,
});

describe('adherenceWindow', () => {
  it('14 días terminando hoy', () => {
    expect(adherenceWindow('2026-11-01', '2026-12-31', TODAY)).toEqual({ start: '2026-11-27', end: TODAY });
  });
  it('pauta de 3 días: desde el inicio de la pauta', () => {
    expect(adherenceWindow('2026-12-08', '2026-12-31', TODAY)).toEqual({ start: '2026-12-08', end: TODAY });
  });
  it('pauta vencida: termina en su fin', () => {
    expect(adherenceWindow('2026-11-01', '2026-12-05', TODAY)).toEqual({ start: '2026-11-22', end: '2026-12-05' });
  });
  it('null si la pauta aún no empieza', () => {
    expect(adherenceWindow('2026-12-15', '2026-12-31', TODAY)).toBeNull();
  });
});

describe('adherenceLevel', () => {
  it('umbrales 80 y 50', () => {
    expect(adherenceLevel(null)).toBeNull();
    expect(adherenceLevel(1)).toBe('optima');
    expect(adherenceLevel(0.8)).toBe('optima');
    expect(adherenceLevel(0.79)).toBe('media');
    expect(adherenceLevel(0.5)).toBe('media');
    expect(adherenceLevel(0.49)).toBe('baja');
    expect(adherenceLevel(0)).toBe('baja');
  });
});

describe('painAverage', () => {
  it('promedia con 1 decimal dentro del rango e ignora nulos', () => {
    const cs = [
      comp('a', '2026-12-08', { pain: 2 }),
      comp('b', '2026-12-09', { pain: 3 }),
      comp('c', '2026-12-10', { pain: 2 }),
      comp('d', '2026-12-10', { pain: null }),
      comp('e', '2026-11-01', { pain: 9 }),
    ];
    expect(painAverage(cs, '2026-12-01', '2026-12-10')).toBe(2.3);
    expect(painAverage([], '2026-12-01', '2026-12-10')).toBeNull();
  });
});

describe('formatHoursWithout', () => {
  it('formatos', () => {
    expect(formatHoursWithout(48)).toBe('48h sin registro');
    expect(formatHoursWithout(60)).toBe('48h sin registro');
    expect(formatHoursWithout(72)).toBe('72h sin registro');
    expect(formatHoursWithout(100)).toBe('4 días sin registro');
  });
});

describe('patientAlerts: dolor', () => {
  it('EVA 6 alta, 8 aguda, 5 nada', () => {
    const input = base({
      completions: [
        comp('a', '2026-12-07', { pain: 6, note: 'duele', sensations: ['molestia_articular'] }),
        comp('b', '2026-12-08', { pain: 8 }),
        comp('c', '2026-12-09', { pain: 5 }),
        comp('d', '2026-12-10', { pain: 0 }),
      ],
    });
    const dolor = patientAlerts(input, NOW, TODAY).filter((a) => a.kind === 'dolor');
    expect(dolor.map((a) => [a.key, a.kind === 'dolor' && a.severity])).toEqual([
      ['dolor:a', 'alta'],
      ['dolor:b', 'aguda'],
    ]);
    const first = dolor[0]!;
    expect(first.kind === 'dolor' && first.note).toBe('duele');
    expect(first.kind === 'dolor' && first.sensations).toEqual(['molestia_articular']);
  });
  it('registro de hace 15 días no genera alerta', () => {
    const input = base({ completions: [comp('old', '2026-11-25', { pain: 9 })] });
    expect(patientAlerts(input, NOW, TODAY).filter((a) => a.kind === 'dolor')).toEqual([]);
  });
  it('paciente inactivo: sin alertas', () => {
    const input = base({ active: false, completions: [comp('a', '2026-12-09', { pain: 9 })] });
    expect(patientAlerts(input, NOW, TODAY)).toEqual([]);
  });
});

describe('patientAlerts: sin registro', () => {
  it('nunca registró, vinculado hace 72h y con sesión pasada: clave ...:nunca', () => {
    const input = base({ deviceLinkedAt: '2026-12-07T15:00:00Z' });
    const a = patientAlerts(input, NOW, TODAY);
    expect(a).toHaveLength(1);
    expect(a[0]).toMatchObject({ kind: 'sin_registro', key: 'sin_registro:p1:nunca', hoursWithout: 72 });
  });
  it('registró hace más de 48h y faltó la última sesión', () => {
    // Último registro lun 7; la sesión del mié 9 (pasada) no tiene registro.
    const input = base({ completions: [comp('a', '2026-12-07', { createdAt: '2026-12-07T12:00:00Z' })] });
    const a = patientAlerts(input, NOW, TODAY);
    expect(a).toHaveLength(1);
    expect(a[0]).toMatchObject({ kind: 'sin_registro', key: 'sin_registro:p1:2026-12-07' });
  });
  it('una nueva ausencia tras un nuevo registro genera otra clave', () => {
    const old = patientAlerts(base({ completions: [comp('a', '2026-12-04', { createdAt: '2026-12-04T12:00:00Z' })] }), NOW, TODAY);
    const next = patientAlerts(base({ completions: [comp('a', '2026-12-04', { createdAt: '2026-12-04T12:00:00Z' }), comp('b', '2026-12-07', { createdAt: '2026-12-07T12:00:00Z' })] }), NOW, TODAY);
    expect(old[0]!.key).not.toBe(next[0]!.key);
  });
  it('si la última sesión pasada tiene registro no hay alerta (ej. jueves tras registrar el miércoles)', () => {
    const input = base({
      completions: [comp('a', '2026-12-07'), comp('b', '2026-12-09', { createdAt: '2026-12-08T12:00:00Z' })],
    });
    expect(patientAlerts(input, NOW, TODAY)).toEqual([]);
  });
  it('sábado y domingo no disparan si la última sesión (viernes) fue registrada', () => {
    const input = base({
      deviceLinkedAt: '2026-12-01T12:00:00Z',
      completions: [comp('a', '2026-12-11', { createdAt: '2026-12-11T12:00:00Z' })],
    });
    const gaps = (now: string, today: string) => patientAlerts(input, new Date(now), today).filter((a) => a.kind === 'sin_registro');
    expect(gaps('2026-12-12T15:00:00Z', '2026-12-12')).toEqual([]);
    expect(gaps('2026-12-13T15:00:00Z', '2026-12-13')).toEqual([]);
  });
  it('menos de 48h desde la última actividad: sin alerta', () => {
    const input = base({ deviceLinkedAt: '2026-12-09T00:00:00Z' });
    expect(patientAlerts(input, NOW, TODAY)).toEqual([]);
  });
  it('sin vincular: sin alerta; sin pauta vigente: sin alerta', () => {
    expect(patientAlerts(base({ deviceLinkedAt: null }), NOW, TODAY)).toEqual([]);
    expect(patientAlerts(base({ plan: null }), NOW, TODAY)).toEqual([]);
    expect(patientAlerts(base({ plan: { start: '2026-11-01', end: '2026-11-30', items: [ITEM] } }), NOW, TODAY)).toEqual([]);
  });
});

describe('patientSummary', () => {
  it('adherencia, dolor, racha y vinculado', () => {
    const input = base({
      completions: [
        comp('a', '2026-12-03', { pain: 2 }), // jue: no programado
        comp('b', '2026-12-07', { pain: 3 }),
        comp('c', '2026-12-09', { pain: 4 }),
      ],
    });
    const s = patientSummary(input, TODAY);
    // L-M-V entre 01 y 10: lun 7, mié 2, vie 4, lun 7, mié 9 = 4 sesiones; hechas: 7 y 9.
    expect(s.adherence).toMatchObject({ scheduled: 4, done: 2, rate: 0.5, level: 'media' });
    expect(s.painAvg14).toBe(3);
    expect(s.linked).toBe(true);
  });
  it('pauta de 3 días: calcula sobre 3 días, no 14', () => {
    const input = base({
      plan: { start: '2026-12-08', end: '2026-12-31', items: [ITEM] },
      completions: [comp('a', '2026-12-09')],
    });
    // 08 (mar), 09 (mié), 10 (jue): 1 programada (mié), 1 hecha
    expect(patientSummary(input, TODAY).adherence).toMatchObject({ scheduled: 1, done: 1, rate: 1, level: 'optima' });
  });
  it('sin pauta: sin tasa; sin vincular -> linked false', () => {
    const s = patientSummary(base({ plan: null, deviceLinkedAt: null }), TODAY);
    expect(s.adherence).toEqual({ scheduled: 0, done: 0, rate: null, level: null });
    expect(s.streak).toEqual({ current: 0, best: 0 });
    expect(s.painAvg14).toBeNull();
    expect(s.linked).toBe(false);
  });
});

describe('varias pautas reunidas (historia)', () => {
  const OLD: PlanItem = { ...ITEM, id: 'old', active_from: '2026-11-02', active_until: '2026-11-25' };

  it('sin pauta vigente (currentPlan null) no hay alerta de "sin registro" aunque la anterior tenga días sin registro', () => {
    const input = base({ plan: { start: '2026-11-02', end: '2026-11-25', items: [OLD] }, currentPlan: null });
    expect(patientAlerts(input, NOW, TODAY).filter((a) => a.kind === 'sin_registro')).toEqual([]);
  });

  it('resumen: la adherencia de 14 días mira hasta hoy, no el final de una pauta ya terminada', () => {
    const input = base({ plan: { start: '2026-11-02', end: '2026-11-25', items: [OLD] }, currentPlan: null });
    expect(patientSummary(input, TODAY).adherence).toMatchObject({ scheduled: 0, rate: null });
  });
});

describe('patientAlerts: adherencia baja y dolor en alza', () => {
  // 2026-12-10 jueves; L-M-V. Últimos 7 días cerrados: 3 al 9 = vie 4, lun 7 y mié 9 (3 sesiones).
  it('menos de la mitad en 7 días (≥ 3 sesiones): una alerta por semana', () => {
    const input = base({ completions: [comp('a', '2026-12-09', { createdAt: '2026-12-09T14:00:00Z' })] });
    const a = patientAlerts(input, NOW, TODAY).filter((x) => x.kind === 'adherencia_baja');
    expect(a).toEqual([
      { kind: 'adherencia_baja', key: 'adherencia_baja:p1:2026-12-07', patientId: 'p1', done: 1, scheduled: 3, since: '2026-12-03' },
    ]);
  });
  it('la mitad o más, o vinculado hace poco: sin alerta', () => {
    const half = base({ completions: ['2026-12-04', '2026-12-07'].map((d, i) => comp(`h${i}`, d, { createdAt: `2026-12-09T10:00:00Z` })) });
    expect(patientAlerts(half, NOW, TODAY).some((x) => x.kind === 'adherencia_baja')).toBe(false);
    const recent = base({ deviceLinkedAt: '2026-12-08T10:00:00Z', completions: [comp('r', '2026-12-09')] });
    expect(patientAlerts(recent, NOW, TODAY).some((x) => x.kind === 'adherencia_baja')).toBe(false);
  });
  it('dolor que sube 3 días seguidos con registro, bajo el umbral', () => {
    const rising = base({
      completions: [comp('p1', '2026-12-05', { pain: 2 }), comp('p2', '2026-12-08', { pain: 3 }), comp('p3', '2026-12-09', { pain: 5 })],
    });
    expect(patientAlerts(rising, NOW, TODAY).filter((x) => x.kind === 'dolor_alza')).toEqual([
      { kind: 'dolor_alza', key: 'dolor_alza:p3', patientId: 'p1', completionId: 'p3', date: '2026-12-09', values: [2, 3, 5] },
    ]);
    const flat = base({ completions: [comp('f1', '2026-12-05', { pain: 3 }), comp('f2', '2026-12-08', { pain: 3 }), comp('f3', '2026-12-09', { pain: 5 })] });
    expect(patientAlerts(flat, NOW, TODAY).some((x) => x.kind === 'dolor_alza')).toBe(false);
  });
  it('umbral por paciente: con 5, un EVA 5 ya es alerta de dolor (y no "en alza")', () => {
    const input = base({
      painAlertMin: 5,
      completions: [comp('p1', '2026-12-05', { pain: 2 }), comp('p2', '2026-12-08', { pain: 3 }), comp('p3', '2026-12-09', { pain: 5 })],
    });
    const kinds = patientAlerts(input, NOW, TODAY).map((x) => x.kind);
    expect(kinds).toContain('dolor');
    expect(kinds).not.toContain('dolor_alza');
  });
});
