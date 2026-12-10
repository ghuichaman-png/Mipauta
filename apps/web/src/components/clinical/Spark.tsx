import type { DayProgress } from '@/lib/clinicalData';

/** Mini barras de los últimos 14 días: alto = proporción hecha; día sin programación o sin avance = marca baja. */
export function Spark({ days }: { days: DayProgress[] }) {
  const scheduled = days.reduce((n, d) => n + d.scheduled, 0);
  const done = days.reduce((n, d) => n + d.done, 0);
  return (
    <span role="img" aria-label={`Últimos 14 días: ${done} de ${scheduled} ejercicios hechos`} className="flex h-7 items-end gap-0.5">
      {days.map((d) => {
        const ratio = d.scheduled > 0 ? d.done / d.scheduled : 0;
        return (
          <i
            key={d.date}
            className={`block flex-1 rounded-[2px] ${ratio > 0 ? 'bg-strong' : 'bg-surface-container'}`}
            style={{ height: ratio > 0 ? Math.max(ratio * 28, 5) : 5 }}
          />
        );
      })}
    </span>
  );
}
