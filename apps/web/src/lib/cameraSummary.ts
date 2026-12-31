/**
 * Lo que midió la cámara del paciente (completions.camera_metrics), resumido por ejercicio para la ficha.
 * Cada registro diario puede traer varias series; una "sesión" es un día.
 */

interface RepIn {
  score?: number;
  rangoPct?: number;
  fallas?: unknown[];
}
interface SeriesIn {
  resumen?: { reps?: number; validas?: number; scoreProm?: number; idaProm?: number; vueltaProm?: number; perdidaSerie?: number };
  reps?: RepIn[];
}

export interface CameraRow {
  date: string;
  exercise: string;
  metrics: unknown;
}

export interface CameraSession {
  date: string;
  series: number;
  reps: number;
  validas: number;
  score: number | null;
  rangoPct: number | null;
  ida: number | null;
  vuelta: number | null;
  perdida: number | null;
}

export interface CameraExercise {
  exercise: string;
  /** Más recientes primero (hasta 8). */
  sessions: CameraSession[];
  /** De las últimas 5 sesiones. */
  recent: { validasPct: number | null; rangoPct: number | null; ida: number | null; vuelta: number | null; perdida: number | null };
  /** Fallas más repetidas en las últimas 5 sesiones, sobre el total de repeticiones. */
  faults: { aviso: string; count: number }[];
  repsRecent: number;
}

const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const avg = (xs: (number | null)[]): number | null => {
  const v = xs.filter((x): x is number => x !== null);
  return v.length ? Math.round((v.reduce((a, b) => a + b, 0) / v.length) * 10) / 10 : null;
};
/** Promedio de un resumen por serie, pesado por repeticiones. */
function weighted(series: SeriesIn[], pick: (s: SeriesIn) => number | null): number | null {
  let sum = 0;
  let n = 0;
  for (const s of series) {
    const v = pick(s);
    const w = num(s.resumen?.reps) ?? 0;
    if (v === null || w === 0) continue;
    sum += v * w;
    n += w;
  }
  return n ? Math.round((sum / n) * 10) / 10 : null;
}

function seriesOf(metrics: unknown): SeriesIn[] {
  if (!metrics || typeof metrics !== 'object') return [];
  const s = (metrics as { series?: unknown }).series;
  return Array.isArray(s) ? (s.filter((x) => x && typeof x === 'object') as SeriesIn[]) : [];
}

function faultText(f: unknown): string | null {
  if (typeof f === 'string') return f.trim() || null;
  if (f && typeof f === 'object' && typeof (f as { aviso?: unknown }).aviso === 'string') return ((f as { aviso: string }).aviso).trim() || null;
  return null;
}

export function summarizeCamera(rows: CameraRow[]): CameraExercise[] {
  const byExercise = new Map<string, CameraRow[]>();
  for (const r of rows) {
    if (!seriesOf(r.metrics).length) continue;
    byExercise.set(r.exercise, [...(byExercise.get(r.exercise) ?? []), r]);
  }
  return [...byExercise.entries()]
    .map(([exercise, list]) => {
      const sorted = [...list].sort((a, b) => b.date.localeCompare(a.date));
      const sessions = sorted.map((r): CameraSession => {
        const series = seriesOf(r.metrics);
        const reps = series.flatMap((s) => s.reps ?? []);
        return {
          date: r.date,
          series: series.length,
          reps: series.reduce((n, s) => n + (num(s.resumen?.reps) ?? s.reps?.length ?? 0), 0),
          validas: series.reduce((n, s) => n + (num(s.resumen?.validas) ?? 0), 0),
          score: weighted(series, (s) => num(s.resumen?.scoreProm)),
          rangoPct: avg(reps.map((x) => num(x.rangoPct))),
          ida: weighted(series, (s) => num(s.resumen?.idaProm)),
          vuelta: weighted(series, (s) => num(s.resumen?.vueltaProm)),
          perdida: avg(series.map((s) => num(s.resumen?.perdidaSerie))),
        };
      });
      const last5 = sessions.slice(0, 5);
      const reps5 = last5.reduce((n, s) => n + s.reps, 0);
      const valid5 = last5.reduce((n, s) => n + s.validas, 0);
      const faults = new Map<string, number>();
      for (const r of sorted.slice(0, 5)) {
        for (const s of seriesOf(r.metrics)) {
          for (const rep of s.reps ?? []) {
            // Una falla cuenta una vez por repetición.
            for (const f of new Set((rep.fallas ?? []).map(faultText).filter((x): x is string => !!x))) faults.set(f, (faults.get(f) ?? 0) + 1);
          }
        }
      }
      return {
        exercise,
        sessions: sessions.slice(0, 8),
        recent: {
          validasPct: reps5 ? Math.round((valid5 / reps5) * 100) : null,
          rangoPct: avg(last5.map((s) => s.rangoPct)),
          ida: avg(last5.map((s) => s.ida)),
          vuelta: avg(last5.map((s) => s.vuelta)),
          perdida: avg(last5.map((s) => s.perdida)),
        },
        faults: [...faults.entries()]
          .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
          .slice(0, 3)
          .map(([aviso, count]) => ({ aviso, count })),
        repsRecent: reps5,
      };
    })
    .sort((a, b) => (b.sessions[0]?.date ?? '').localeCompare(a.sessions[0]?.date ?? ''));
}
