import { describe, expect, it } from 'vitest';
import { currentStreak, itemsForDate, SENSATIONS, weekStatus, weeklyPainAverages } from './patientProgress';
import type { Completion, PlanItem } from './types';

// 2026-12-07 es lunes.
const A: PlanItem = { id: 'a', schedule: { kind: 'weekdays', days: [1, 3, 5] } };
const B: PlanItem = { id: 'b', schedule: { kind: 'weekdays', days: [1, 5] } };
const done = (planItemId: string, date: string, pain: number | null = null): Completion => ({
  planItemId,
  date,
  status: 'hecho',
  pain,
});

describe('SENSATIONS', () => {
  it('trae los 5 valores permitidos con sus etiquetas', () => {
    expect(SENSATIONS.map((s) => s.value)).toEqual([
      'sin_dolor',
      'tirantez_leve',
      'fatiga_muscular',
      'molestia_articular',
      'inestabilidad',
    ]);
    expect(SENSATIONS.map((s) => s.label)).toEqual([
      'Sin dolor',
      'Tirantez leve',
      'Fatiga muscular',
      'Molestia articular',
      'Inestabilidad',
    ]);
  });
});

describe('itemsForDate', () => {
  it('devuelve solo los ítems programados ese día de la semana', () => {
    expect(itemsForDate([A, B], '2026-12-07').map((i) => i.id)).toEqual(['a', 'b']); // lunes
    expect(itemsForDate([A, B], '2026-12-09').map((i) => i.id)).toEqual(['a']); // miércoles
    expect(itemsForDate([A, B], '2026-12-08')).toEqual([]); // martes
  });
});

describe('currentStreak', () => {
  it('cuenta días programados consecutivos completos; los días de descanso no cortan', () => {
    const c = [done('a', '2026-12-07'), done('a', '2026-12-09'), done('a', '2026-12-11')];
    expect(currentStreak([A], c, '2026-12-11', '2026-12-07')).toEqual({ current: 3, best: 3 });
    // sábado (descanso) como "hoy": sigue 3
    expect(currentStreak([A], c, '2026-12-12', '2026-12-07')).toEqual({ current: 3, best: 3 });
  });

  it('un día programado pasado sin completar corta la racha', () => {
    const c = [done('a', '2026-12-07'), done('a', '2026-12-11')];
    expect(currentStreak([A], c, '2026-12-11', '2026-12-07')).toEqual({ current: 1, best: 1 });
  });

  it('hoy incompleto no corta la racha (pero tampoco suma)', () => {
    const c = [done('a', '2026-12-07'), done('a', '2026-12-09')];
    expect(currentStreak([A], c, '2026-12-11', '2026-12-07')).toEqual({ current: 2, best: 2 });
  });

  it('best conserva la mejor racha histórica', () => {
    const c = [
      done('a', '2026-12-07'),
      done('a', '2026-12-09'),
      done('a', '2026-12-11'),
      // lunes 14 omitido
      done('a', '2026-12-16'),
    ];
    expect(currentStreak([A], c, '2026-12-16', '2026-12-07')).toEqual({ current: 1, best: 3 });
  });

  it('con varios ítems el día solo cuenta si todos están hechos; no_pude no cuenta', () => {
    const c: Completion[] = [done('a', '2026-12-07'), { planItemId: 'b', date: '2026-12-07', status: 'no_pude' }];
    // hoy incompleto no corta, pero tampoco suma
    expect(currentStreak([A, B], c, '2026-12-07', '2026-12-07')).toEqual({ current: 0, best: 0 });
    // un día pasado con un ítem 'no_pude' corta la racha
    expect(currentStreak([A, B], c, '2026-12-09', '2026-12-07')).toEqual({ current: 0, best: 0 });
    const both = [done('a', '2026-12-07'), done('b', '2026-12-07')];
    expect(currentStreak([A, B], both, '2026-12-07', '2026-12-07')).toEqual({ current: 1, best: 1 });
  });

  it('sin ítems o antes del inicio: 0', () => {
    expect(currentStreak([], [], '2026-12-11', '2026-12-07')).toEqual({ current: 0, best: 0 });
    expect(currentStreak([A], [], '2026-12-01', '2026-12-07')).toEqual({ current: 0, best: 0 });
  });
});

describe('weeklyPainAverages', () => {
  it('promedia EVA por semana de tratamiento con 1 decimal, ignora null y marca semanas vacías con null', () => {
    const c = [
      done('a', '2026-12-07', 4),
      done('a', '2026-12-09', 3),
      done('a', '2026-12-11', 4),
      done('a', '2026-12-21', 7),
      done('a', '2026-12-23', null),
    ];
    expect(weeklyPainAverages(c, '2026-12-07', '2026-12-23')).toEqual([
      { week: 1, average: 3.7 },
      { week: 2, average: null },
      { week: 3, average: 7 },
    ]);
  });

  it('hoy antes del inicio: sin semanas; ignora registros fuera de rango', () => {
    expect(weeklyPainAverages([], '2026-12-07', '2026-12-01')).toEqual([]);
    expect(weeklyPainAverages([done('a', '2026-12-01', 9)], '2026-12-07', '2026-12-08')).toEqual([
      { week: 1, average: null },
    ]);
  });
});

describe('weekStatus', () => {
  it('descanso, hecho, pendiente (hoy y futuro) en la semana en curso', () => {
    const r = weekStatus([A], [done('a', '2026-12-07')], '2026-12-07', '2026-12-09');
    expect(r).toEqual([
      { date: '2026-12-07', state: 'hecho' },
      { date: '2026-12-08', state: 'descanso' },
      { date: '2026-12-09', state: 'pendiente' },
      { date: '2026-12-10', state: 'descanso' },
      { date: '2026-12-11', state: 'pendiente' },
      { date: '2026-12-12', state: 'descanso' },
      { date: '2026-12-13', state: 'descanso' },
    ]);
  });

  it('día pasado sin registro: omitido; con parte de los ítems: parcial', () => {
    const r = weekStatus([A, B], [done('a', '2026-12-11'), done('a', '2026-12-07'), done('b', '2026-12-07')], '2026-12-07', '2026-12-13');
    expect(r.map((d) => d.state)).toEqual(['hecho', 'descanso', 'omitido', 'descanso', 'parcial', 'descanso', 'descanso']);
  });
});

describe('itemsForDate con vigencia', () => {
  it('excluye un ítem antes de active_from y después de active_until', () => {
    const items: PlanItem[] = [
      { id: 'a', schedule: { kind: 'weekdays', days: [3] }, active_until: '2026-12-08' },
      { id: 'b', schedule: { kind: 'weekdays', days: [3] }, active_from: '2026-12-09' },
    ];
    expect(itemsForDate(items, '2026-12-02').map((i) => i.id)).toEqual(['a']);
    expect(itemsForDate(items, '2026-12-09').map((i) => i.id)).toEqual(['b']);
  });
});
