import type { DayProgress } from '@/lib/clinicalData';

const LETTERS = ['D', 'L', 'M', 'M', 'J', 'V', 'S'];
const MAX_BLOCKS = 5;

/** Ejercicios hechos por día (últimos 14): un bloque por ejercicio programado; lleno = hecho, con borde = pendiente. */
export function DailyBars({ days }: { days: DayProgress[] }) {
  const total = days.reduce((n, d) => n + d.done, 0);
  const planned = days.reduce((n, d) => n + d.scheduled, 0);
  return (
    <div className="flex flex-col gap-1.5">
      <div role="img" aria-label={`Ejercicios hechos por día, últimos 14 días: ${total} de ${planned}`} className="grid h-[130px] grid-cols-14 items-end gap-1">
        {days.map((d, i) => {
          const shown = Math.min(d.scheduled, MAX_BLOCKS);
          const filled = Math.min(d.done, shown);
          const today = i === days.length - 1;
          return (
            <div key={d.date} className="flex flex-col justify-end gap-[3px]">
              {shown === 0 ? (
                <i className="block h-1.5 rounded-[4px] bg-surface-container" />
              ) : (
                Array.from({ length: shown }, (_, j) => {
                  const on = j >= shown - filled; // los llenos abajo
                  return (
                    <i
                      key={j}
                      className={`block h-6 rounded-[4px] ${on ? (today ? 'bg-success' : 'bg-strong') : 'shadow-[inset_0_0_0_2px_var(--color-outline-variant)]'}`}
                    />
                  );
                })
              )}
            </div>
          );
        })}
      </div>
      <div aria-hidden="true" className="grid grid-cols-14 gap-1 text-center text-label-sm font-normal text-on-surface-variant">
        {days.map((d) => (
          <span key={d.date}>{LETTERS[new Date(`${d.date}T00:00:00Z`).getUTCDay()]}</span>
        ))}
      </div>
    </div>
  );
}
