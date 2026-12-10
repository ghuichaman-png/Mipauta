import Link from 'next/link';
import { Badge, Icon, Input } from '@/components/ui';
import type { DayProgress, ListStatus } from '@/lib/clinicalData';
import type { PatientRow } from '@/lib/db';
import { NewPatientForm } from './NewPatientForm';

interface Props {
  patients: PatientRow[];
  selectedId?: string;
  q: string;
  showDischarged: boolean;
  /** Nombre del tratante por user_id (solo coordinador/admin). */
  ownerNames?: Map<string, string>;
  /** Adherencia y estado por paciente (id). */
  statuses?: Map<string, ListStatus>;
}

/** Orden de atención: dolor abierto, luego sin registro, luego el resto (se conserva el orden original dentro de cada grupo). */
function attention(st: ListStatus | undefined): number {
  if (st?.badge.tone === 'error') return 0;
  if (st?.badge.tone === 'warning') return 1;
  return 2;
}

const HOT_ROW = 'bg-[linear-gradient(90deg,var(--color-error-container),transparent_60%)]';

/** Mini barras de los últimos 14 días: alto = proporción hecha; día sin programación o sin avance = marca baja. */
function Spark({ days }: { days: DayProgress[] }) {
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

/** Lista de pacientes: solo código y condición (nunca datos personales). */
export function PatientList({ patients, selectedId, q, showDischarged, ownerNames, statuses }: Props) {
  const needle = q.trim().toLowerCase();
  const compact = selectedId !== undefined;
  const rows = patients
    .filter((p) => p.active === !showDischarged && (!needle || p.code.toLowerCase().includes(needle) || p.condition_label.toLowerCase().includes(needle)))
    .map((p, i) => ({ p, i, st: statuses?.get(p.id) }))
    .sort((a, b) => attention(a.st) - attention(b.st) || a.i - b.i);

  return (
    <section aria-label="Pacientes" className="flex flex-col gap-gutter-md">
      <header className="flex flex-wrap items-end justify-between gap-gutter-sm">
        <div className="flex flex-col gap-gutter-xs">
          <h2 className={`font-display ${compact ? 'text-headline-md' : 'text-headline-lg'} text-on-surface`}>
            {showDischarged ? 'Dados de alta' : 'Pacientes activos'}
          </h2>
          {!compact && (
            <p className="text-body-md text-on-surface-variant">
              <span className="font-mono">{rows.length}</span> {showDischarged ? 'dados de alta' : 'activos'}. Primero los que necesitan atención.
            </p>
          )}
        </div>
        {compact && (
          <Badge tone="neutral">
            <span className="font-mono">{rows.length}</span>
          </Badge>
        )}
      </header>

      <form action="/pacientes" className="relative flex items-center">
        <Icon name="search" className="pointer-events-none absolute left-3 z-10 text-on-surface-variant" />
        <Input type="search" name="q" defaultValue={q} aria-label="Buscar paciente" placeholder="Buscar por código o lesión..." className="pl-11" />
        {showDischarged && <input type="hidden" name="altas" value="1" />}
      </form>

      {!showDischarged && <NewPatientForm />}

      {!compact && rows.length > 0 && (
        <div
          aria-hidden="true"
          className="hidden grid-cols-[110px_minmax(0,1fr)_100px_200px_80px_170px] items-center gap-gutter-md border-b-[3px] border-strong px-gutter-sm pb-2 text-label-sm text-on-surface-variant md:grid"
        >
          <span>Código</span>
          <span>Condición</span>
          <span>Adherencia</span>
          <span>Últimos 14 días</span>
          <span>EVA</span>
          <span>Estado</span>
        </div>
      )}

      <ul className="flex flex-col">
        {rows.map(({ p, st }) => {
          const selected = p.id === selectedId;
          const hot = st?.badge.tone === 'error';
          const owner = ownerNames?.get(p.owner_id);
          const hasDays = !!st && st.days.some((d) => d.scheduled > 0);
          const rate = st ? (st.ratePct === null ? '—' : `${st.ratePct}%`) : null;
          const rateHot = !!st && st.ratePct !== null && st.ratePct < 50;
          return (
            <li key={p.id} className="border-b-[1.5px] border-surface-container">
              {compact ? (
                <Link
                  href={`/pacientes/${p.id}`}
                  aria-current={selected ? 'page' : undefined}
                  className={`flex items-center gap-gutter-md rounded-btn-sm px-gutter-sm py-3 transition-colors duration-[120ms] ${
                    selected ? 'bg-surface-container shadow-[inset_4px_0_0_var(--color-signal)]' : hot ? HOT_ROW : 'hover:bg-surface-container'
                  }`}
                >
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="font-display text-[30px] leading-none text-on-surface">{p.code}</span>
                    <span className="truncate text-body-md text-on-surface-variant">{p.condition_label}</span>
                    {owner && <span className="truncate text-label-sm font-normal text-on-surface-variant">Tratante: {owner}</span>}
                  </span>
                  {st && (
                    <span className="flex shrink-0 flex-col items-end gap-gutter-xs">
                      <span className={`font-display text-[34px] leading-none ${rateHot ? 'text-error-ink' : 'text-on-surface'}`}>{rate}</span>
                      <Badge tone={st.badge.tone}>{st.badge.label}</Badge>
                      {st.badge.label === 'Al día' && st.streak > 0 && (
                        <span className="font-mono text-label-sm font-normal text-on-surface-variant">Racha {st.streak}</span>
                      )}
                    </span>
                  )}
                </Link>
              ) : (
                <Link
                  href={`/pacientes/${p.id}`}
                  className={`grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-gutter-md gap-y-1 px-gutter-sm py-3 transition-colors duration-[120ms] md:grid-cols-[110px_minmax(0,1fr)_100px_200px_80px_170px] ${
                    hot ? HOT_ROW : 'hover:bg-surface-container'
                  }`}
                >
                  <span className="font-extrabold text-on-surface">{p.code}</span>
                  <span className="order-last col-span-2 flex min-w-0 flex-col md:order-none md:col-span-1">
                    <span className="truncate text-body-md text-on-surface">{p.condition_label}</span>
                    {owner && <span className="truncate text-label-sm font-normal text-on-surface-variant">Tratante: {owner}</span>}
                  </span>
                  <span className={`hidden font-display text-[42px] leading-none md:block ${rateHot ? 'text-error-ink' : 'text-on-surface'}`}>{rate ?? '—'}</span>
                  <span className="hidden md:block">{hasDays && st ? <Spark days={st.days} /> : null}</span>
                  <span
                    className={`hidden font-display text-[34px] leading-none md:block ${st?.painAvg != null && st.painAvg >= 7 ? 'text-error-ink' : 'text-on-surface'}`}
                  >
                    {st?.painAvg != null ? st.painAvg.toFixed(1).replace('.', ',') : '—'}
                  </span>
                  <span className="flex items-center justify-end gap-gutter-sm md:justify-start">
                    <span className="font-display text-[34px] leading-none md:hidden">{rate ?? '—'}</span>
                    {st && <Badge tone={st.badge.tone}>{st.badge.label}</Badge>}
                    {st && st.badge.label === 'Al día' && st.streak > 0 && (
                      <span className="hidden font-mono text-label-sm font-normal text-on-surface-variant xl:inline">Racha {st.streak}</span>
                    )}
                  </span>
                </Link>
              )}
            </li>
          );
        })}
        {rows.length === 0 && (
          <li className="rounded-lg border-2 border-dashed border-outline-variant p-gutter-lg text-center text-body-md text-on-surface-variant">
            {showDischarged ? 'No hay pacientes dados de alta.' : 'Aún no hay pacientes. Crea el primero con «Nuevo paciente».'}
          </li>
        )}
      </ul>

      <Link
        href={showDischarged ? '/pacientes' : '/pacientes?altas=1'}
        className="inline-flex min-h-10 items-center self-start text-label-md text-on-surface-variant underline underline-offset-4 hover:text-on-surface hover:no-underline"
      >
        {showDischarged ? 'Ver pacientes activos' : 'Ver dados de alta'}
      </Link>
    </section>
  );
}
