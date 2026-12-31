import { describe, expect, it } from 'vitest';
import { summarizeCamera } from './cameraSummary';

const serie = (reps: { score: number; rangoPct: number; fallas: string[] }[], ida: number, vuelta: number, perdida: number) => ({
  fecha: '2026-12-10T12:00:00Z',
  ejercicio: 'sentadilla',
  lado: 'der',
  resumen: { reps: reps.length, validas: reps.filter((r) => r.score >= 80).length, scoreProm: reps.reduce((a, r) => a + r.score, 0) / reps.length, idaProm: ida, vueltaProm: vuelta, perdidaSerie: perdida, },
  reps: reps.map((r, i) => ({ n: i + 1, ...r })),
});

describe('summarizeCamera', () => {
  const rows = [
    {
      date: '2026-12-10',
      exercise: 'Sentadilla',
      metrics: {
        series: [
          serie([{ score: 90, rangoPct: 95, fallas: [] }, { score: 60, rangoPct: 70, fallas: ['Baja más lento', 'Baja más lento'] }], 2, 1.5, -10),
          serie([{ score: 85, rangoPct: 90, fallas: [] }, { score: 70, rangoPct: 80, fallas: ['Rodillas afuera'] }], 3, 2, -20),
        ],
      },
    },
    { date: '2026-12-08', exercise: 'Sentadilla', metrics: { series: [serie([{ score: 50, rangoPct: 60, fallas: ['Baja más lento'] }], 1, 1, 0)] } },
    { date: '2026-12-09', exercise: 'Curl', metrics: null },
    { date: '2026-12-09', exercise: 'Curl', metrics: { series: 'roto' } },
  ];
  const [s] = summarizeCamera(rows);

  it('solo ejercicios con series válidas; sesiones de la más reciente a la más antigua', () => {
    expect(summarizeCamera(rows).map((e) => e.exercise)).toEqual(['Sentadilla']);
    expect(s!.sessions.map((x) => [x.date, x.series, x.reps, x.validas])).toEqual([
      ['2026-12-10', 2, 4, 2],
      ['2026-12-08', 1, 1, 0],
    ]);
  });
  it('promedios por sesión pesados por repeticiones', () => {
    expect(s!.sessions[0]).toMatchObject({ score: 76.3, rangoPct: 83.8, ida: 2.5, vuelta: 1.8, perdida: -15 });
  });
  it('últimas sesiones: % bien hechas y fallas más repetidas (una vez por repetición)', () => {
    expect(s!.recent.validasPct).toBe(40);
    expect(s!.faults).toEqual([
      { aviso: 'Baja más lento', count: 2 },
      { aviso: 'Rodillas afuera', count: 1 },
    ]);
  });
});
