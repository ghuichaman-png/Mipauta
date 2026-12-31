import { Card } from '@/components/ui';
import type { CameraExercise } from '@/lib/cameraSummary';
import { formatShortDate } from '@/lib/dates';

const fmt = (v: number | null, unit = '') => (v === null ? '—' : `${String(v).replace('.', ',')}${unit}`);

/** Lo que midió la cámara del paciente, por ejercicio. Solo aparece si hay mediciones. */
export function CameraSummary({ exercises }: { exercises: CameraExercise[] }) {
  return (
    <div className="flex flex-col gap-gutter-md">
      {exercises.map((e) => (
        <Card key={e.exercise} className="flex flex-col gap-gutter-sm">
          <div className="flex flex-wrap items-baseline justify-between gap-gutter-sm">
            <h3 className="text-title-md text-on-surface">{e.exercise}</h3>
            <span className="text-label-md text-on-surface-variant">
              Últimas {Math.min(e.sessions.length, 5)} sesiones · {e.repsRecent} repeticiones
            </span>
          </div>
          <dl className="grid grid-cols-2 gap-gutter-sm sm:grid-cols-4">
            <div>
              <dt className="text-label-sm text-on-surface-variant">Rango completo</dt>
              <dd className="text-title-md text-on-surface">{fmt(e.recent.validasPct, '%')}</dd>
            </div>
            <div>
              <dt className="text-label-sm text-on-surface-variant">Rango alcanzado</dt>
              <dd className="text-title-md text-on-surface">{fmt(e.recent.rangoPct, '%')}</dd>
            </div>
            <div>
              <dt className="text-label-sm text-on-surface-variant">Ida / vuelta</dt>
              <dd className="text-title-md text-on-surface">
                {fmt(e.recent.ida, ' s')} / {fmt(e.recent.vuelta, ' s')}
              </dd>
            </div>
            <div>
              <dt className="text-label-sm text-on-surface-variant">Cambio de velocidad en la serie</dt>
              <dd className="text-title-md text-on-surface">{fmt(e.recent.perdida, '%')}</dd>
            </div>
          </dl>
          {e.faults.length > 0 && (
            <p className="text-body-md text-on-surface-variant">
              Lo que más corrigió la cámara: {e.faults.map((f) => `${f.aviso} (${f.count})`).join(' · ')}
            </p>
          )}
          <details>
            <summary className="cursor-pointer text-label-md text-primary">Ver por sesión</summary>
            <table className="mt-gutter-sm w-full text-left text-body-md">
              <thead className="text-label-sm text-on-surface-variant">
                <tr>
                  <th className="py-1 pr-2 font-normal">Día</th>
                  <th className="py-1 pr-2 font-normal">Series</th>
                  <th className="py-1 pr-2 font-normal">Rango completo</th>
                  <th className="py-1 pr-2 font-normal">Puntaje</th>
                  <th className="py-1 pr-2 font-normal">Rango</th>
                </tr>
              </thead>
              <tbody>
                {e.sessions.map((s) => (
                  <tr key={s.date} className="border-t border-outline-variant">
                    <td className="py-1 pr-2">{formatShortDate(s.date)}</td>
                    <td className="py-1 pr-2">{s.series}</td>
                    <td className="py-1 pr-2">
                      {s.validas} de {s.reps}
                    </td>
                    <td className="py-1 pr-2">{fmt(s.score)}</td>
                    <td className="py-1 pr-2">{fmt(s.rangoPct, '%')}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </details>
        </Card>
      ))}
      <p className="text-label-sm text-on-surface-variant">
        Mediciones del celular del paciente, sin video. Sirven para ver tendencias, no reemplazan tu evaluación.
      </p>
    </div>
  );
}
