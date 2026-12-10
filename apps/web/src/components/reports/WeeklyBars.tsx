import { formatShortDate } from '@/lib/dates';

interface Props {
  data: { start: string; end: string; scheduled: number; done: number; rate: number | null }[];
}

const GRID = [100, 50, 0];
const CHART_H = 160;

/**
 * Barras de adherencia por semana (una sola serie: sin leyenda, el título la nombra).
 * Marcas finas con extremo redondeado de 4px y base anclada; cuadrícula recesiva; etiqueta solo en la última
 * semana y en la máxima; el resto va en el tooltip (title) y en la tabla.
 */
export function WeeklyBars({ data }: Props) {
  const rates = data.map((d) => d.rate);
  const max = Math.max(...rates.map((r) => r ?? -1));
  const last = data.length - 1;
  return (
    <figure className="flex flex-col gap-gutter-sm">
      <div className="flex gap-gutter-sm">
        <div className="flex flex-col justify-between text-right font-mono text-label-sm text-on-surface-variant" style={{ height: CHART_H }}>
          {GRID.map((g) => (
            <span key={g}>{g}%</span>
          ))}
        </div>
        <div className="relative flex-1" style={{ height: CHART_H }}>
          {GRID.map((g) => (
            <div key={g} className="absolute inset-x-0 border-t border-outline-variant/60" style={{ bottom: `${g}%` }} />
          ))}
          <ul className="absolute inset-0 flex items-end justify-around gap-[2px] px-1">
            {data.map((d, i) => {
              const pct = d.rate === null ? 0 : Math.round(d.rate * 100);
              const tip = `${formatShortDate(d.start)} – ${formatShortDate(d.end)}: ${d.rate === null ? 'sin sesiones programadas' : `${pct}% (${d.done} de ${d.scheduled} sesiones)`}`;
              const showLabel = d.rate !== null && (i === last || d.rate === max);
              return (
                <li key={d.start} title={tip} className="group relative flex h-full max-w-10 flex-1 flex-col justify-end">
                  {showLabel && (
                    <span className="mb-1 text-center font-mono text-label-sm text-on-surface" style={{ position: 'relative' }}>
                      {pct}%
                    </span>
                  )}
                  <div
                    className={`w-full rounded-t-[4px] transition-opacity duration-[120ms] group-hover:opacity-80 ${i === last ? 'bg-signal' : 'bg-strong'}`}
                    style={{ height: `${pct}%`, minHeight: d.rate === null ? 0 : 2 }}
                  />
                </li>
              );
            })}
          </ul>
        </div>
      </div>
      <div className="flex gap-gutter-sm">
        <div className="invisible font-mono text-label-sm">100%</div>
        <ul className="flex flex-1 justify-around gap-[2px] px-1">
          {data.map((d) => (
            <li key={d.start} className="max-w-10 flex-1 text-center font-mono text-label-sm text-on-surface-variant">
              {d.start.slice(8)}/{d.start.slice(5, 7)}
            </li>
          ))}
        </ul>
      </div>
      <figcaption className="text-label-sm text-on-surface-variant">Cada barra es una semana (fecha de inicio).</figcaption>
      <details className="text-label-md text-on-surface-variant">
        <summary className="min-h-10 cursor-pointer py-2 hover:text-on-surface">Ver tabla</summary>
        <table className="mt-gutter-sm w-full text-left">
          <thead>
            <tr>
              <th className="py-1 font-semibold">Semana</th>
              <th className="py-1 text-right font-semibold">Adherencia</th>
              <th className="py-1 text-right font-semibold">Sesiones</th>
            </tr>
          </thead>
          <tbody>
            {data.map((d) => (
              <tr key={d.start}>
                <td className="py-0.5 font-mono">{formatShortDate(d.start)} – {formatShortDate(d.end)}</td>
                <td className="py-0.5 text-right font-mono">{d.rate === null ? '—' : `${Math.round(d.rate * 100)}%`}</td>
                <td className="py-0.5 text-right font-mono">{d.done} de {d.scheduled}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </figure>
  );
}
