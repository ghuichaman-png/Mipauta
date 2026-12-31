import Link from 'next/link';
import { formatShortDate } from '@/lib/dates';
import type { PhaseSummary, TreatmentWeek } from '@/lib/treatmentHistory';

const pct = (r: number | null) => (r === null ? '—' : `${Math.round(r * 100)}%`);
const STATUS: Record<PhaseSummary['status'], string> = { terminada: 'Terminada', vigente: 'Vigente', programada: 'Programada' };

/** Todo el tratamiento: una tarjeta por pauta (con su adherencia y EVA) y la adherencia de cada semana desde el inicio. */
export function TreatmentHistory({
  patientId,
  phases,
  weeks,
  selectedId,
}: {
  patientId: string;
  phases: PhaseSummary[];
  weeks: TreatmentWeek[];
  selectedId: string | null;
}) {
  if (phases.length === 0) return null;
  return (
    <section aria-label="Historia del tratamiento" className="flex flex-col gap-gutter-md">
      <h2 className="flex items-baseline justify-between gap-gutter-sm text-title-lg text-on-surface">
        Historia del tratamiento
        <span className="text-label-sm font-normal text-on-surface-variant">todas las pautas</span>
      </h2>
      <ol className="flex flex-wrap gap-gutter-sm">
        {phases.map((p) => {
          const selected = p.id === selectedId;
          return (
            <li key={p.id} className="min-w-[150px] flex-1">
              <Link
                href={`/pacientes/${patientId}?pauta=${p.id}#pauta`}
                aria-current={selected ? 'true' : undefined}
                className={`flex h-full flex-col gap-0.5 rounded-lg px-gutter-md py-gutter-sm transition-colors duration-[120ms] ${
                  selected ? 'bg-signal-soft shadow-[inset_0_0_0_2px_var(--color-signal)]' : 'bg-surface-container-low hover:bg-surface-container'
                }`}
              >
                <span className="flex items-baseline justify-between gap-gutter-sm">
                  <span className="text-label-lg text-on-surface">{p.label}</span>
                  <span className="text-label-sm font-normal text-on-surface-variant">{STATUS[p.status]}</span>
                </span>
                <span className="font-mono text-label-sm font-normal text-on-surface-variant">
                  {formatShortDate(p.start)} – {formatShortDate(p.end, true)}
                </span>
                <span className={`font-display text-[34px] leading-none tabular-nums ${p.rate !== null && p.rate < 0.6 ? 'text-error-ink' : 'text-on-surface'}`}>
                  {p.status === 'programada' ? '—' : pct(p.rate)}
                </span>
                <span className="text-label-sm font-normal text-on-surface-variant">
                  {p.status === 'programada'
                    ? 'Aún no empieza'
                    : `${p.done} de ${p.scheduled} sesiones${p.painAvg === null ? '' : ` · EVA ${p.painAvg.toFixed(1).replace('.', ',')}`}`}
                </span>
              </Link>
            </li>
          );
        })}
      </ol>

      {weeks.length > 1 && (
        <div className="flex flex-col gap-1.5">
          <div
            role="img"
            aria-label={`Adherencia por semana de tratamiento: ${weeks.map((w) => `semana ${w.week} ${pct(w.rate)}`).join(', ')}`}
            className="flex h-[120px] items-end gap-1"
          >
            {weeks.map((w) => (
              <span key={w.start} className={`relative flex h-full flex-1 flex-col justify-end rounded-[4px] bg-surface-container-low ${w.newPlan ? 'ml-1.5' : ''}`}>
                {w.newPlan && <span aria-hidden className="absolute -left-[5px] top-0 bottom-0 border-l-2 border-dashed border-signal" />}
                <span
                  className={`block rounded-[4px] ${w.rate !== null && w.rate < 0.6 ? 'bg-error' : 'bg-strong'}`}
                  style={{ height: w.rate === null ? 0 : `${Math.max(w.rate * 100, 4)}%` }}
                />
              </span>
            ))}
          </div>
          <div aria-hidden className="flex gap-1 text-center text-label-sm font-normal text-on-surface-variant">
            {weeks.map((w) => (
              <span key={w.start} className={`flex-1 ${w.newPlan ? 'ml-1.5' : ''}`}>
                S{w.week}
              </span>
            ))}
          </div>
          <p className="text-label-sm font-normal text-on-surface-variant">Semanas de tratamiento. La línea punteada marca el inicio de otra pauta.</p>
        </div>
      )}
    </section>
  );
}
