'use client';

import type { CameraKey, CameraRules } from '@app/shared';
import { useCoach } from '@/lib/coach';
import { RepClock, RepFigure } from './RepFigure';

/** Ficha: movimiento, meta y ritmo que verá el paciente, con la figura haciéndolo. */
export function FigureSummary({ move, rules, camera }: { move: CameraKey; rules: CameraRules | null; camera: boolean }) {
  const coach = useCoach();
  if (!coach) return <p className="text-body-md text-on-surface-variant">{coach === null ? 'No se pudo cargar la figura.' : 'Cargando la figura…'}</p>;
  const ex = { ...coach.EXERCISES[move], ...rules };
  const down = ex.ida === 'excentrica';
  const s = (n: number) => `${n.toLocaleString('es-CL')} s`;
  const rows: [string, string][] = [
    ['Movimiento', ex.nombre],
    [`Recorrido (${coach.MEASURE_LABEL[ex.principal].toLowerCase()})`, `De ${ex.reposo}° a ${ex.meta}°`],
    ['Ritmo', [`${down ? 'baja' : 'sube'} ${s(ex.tempo.ida)}`, ex.tempo.pausa ? `pausa ${s(ex.tempo.pausa)}` : '', `${down ? 'sube' : 'baja'} ${s(ex.tempo.vuelta)}`].filter(Boolean).join(' · ')],
    ['Revisión con cámara', camera ? (ex.limites.length ? `Sí. Avisa: ${ex.limites.map((l) => l.aviso).join(', ')}` : 'Sí, solo recorrido y ritmo') : 'No'],
    ['Valores', rules ? 'Definidos por el tratante' : 'De partida, sin ajustar'],
  ];
  return (
    <div className="flex flex-wrap items-center gap-gutter-lg">
      <div className="w-40 rounded-lg bg-ink p-2">
        <RepClock coach={coach} ex={ex}>
          {(now) => <RepFigure coach={coach} ex={ex} g={now.g} />}
        </RepClock>
      </div>
      <dl className="grid min-w-0 flex-1 grid-cols-[auto_minmax(0,1fr)] gap-x-gutter-md gap-y-gutter-sm text-body-md">
        {rows.map(([k, v]) => (
          <div key={k} className="contents">
            <dt className="text-on-surface-variant">{k}</dt>
            <dd className="text-on-surface">{v}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
