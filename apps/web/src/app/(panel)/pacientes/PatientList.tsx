import Link from 'next/link';
import { Badge, Icon } from '@/components/ui';
import type { ListStatus } from '@/lib/clinicalData';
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

/** Lista de pacientes: solo código y condición (nunca datos personales). */
export function PatientList({ patients, selectedId, q, showDischarged, ownerNames, statuses }: Props) {
  const needle = q.trim().toLowerCase();
  const rows = patients.filter(
    (p) => p.active === !showDischarged && (!needle || p.code.toLowerCase().includes(needle) || p.condition_label.toLowerCase().includes(needle)),
  );

  return (
    <section aria-label="Pacientes" className="flex flex-col gap-gutter-md">
      <header className="flex items-center justify-between gap-gutter-sm">
        <h2 className="font-headline text-title-lg text-on-surface">{showDischarged ? 'Dados de alta' : 'Pacientes activos'}</h2>
        <Badge>
          <span className="font-mono">{rows.length}</span>
        </Badge>
      </header>

      <form action="/pacientes" className="relative flex items-center">
        <Icon name="search" className="pointer-events-none absolute left-3 text-outline" />
        <input
          type="search"
          name="q"
          defaultValue={q}
          aria-label="Buscar paciente"
          placeholder="Buscar por código o lesión..."
          className="w-full rounded-control border border-outline-variant bg-surface-container-lowest py-2.5 pl-10 pr-gutter-md text-body-md text-on-surface placeholder:text-outline focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
        />
        {showDischarged && <input type="hidden" name="altas" value="1" />}
      </form>

      {!showDischarged && <NewPatientForm />}

      <ul className="flex flex-col gap-gutter-sm">
        {rows.map((p) => {
          const selected = p.id === selectedId;
          const st = statuses?.get(p.id);
          return (
            <li key={p.id}>
              <Link
                href={`/pacientes/${p.id}`}
                aria-current={selected ? 'page' : undefined}
                className={`flex items-center gap-gutter-md rounded-md border p-gutter-md transition-colors duration-[120ms] ${
                  selected ? 'border-primary bg-surface-container-low' : 'border-outline-variant bg-surface-container-lowest hover:border-primary'
                }`}
              >
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-surface-container font-mono text-label-md text-on-surface-variant">
                  {p.code.slice(-2)}
                </span>
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="font-mono text-mono-md text-on-surface">{p.code}</span>
                  <span className="truncate text-body-md text-on-surface-variant">{p.condition_label}</span>
                  {ownerNames?.has(p.owner_id) && (
                    <span className="truncate text-label-sm text-on-surface-variant">Tratante: {ownerNames.get(p.owner_id)}</span>
                  )}
                </span>
                {st && (
                  <span className="flex shrink-0 flex-col items-end gap-gutter-xs">
                    <span className="font-mono text-mono-md text-on-surface">{st.ratePct === null ? '—' : `${st.ratePct}%`}</span>
                    <Badge tone={st.badge.tone}>{st.badge.label}</Badge>
                    {st.badge.label === 'Al día' && st.streak > 0 && (
                      <span className="font-mono text-label-sm text-on-surface-variant">Racha {st.streak}</span>
                    )}
                  </span>
                )}
              </Link>
            </li>
          );
        })}
        {rows.length === 0 && (
          <li className="rounded-md border border-dashed border-outline-variant p-gutter-lg text-center text-body-md text-on-surface-variant">
            {showDischarged ? 'No hay pacientes dados de alta.' : 'Aún no hay pacientes. Crea el primero con «Nuevo paciente».'}
          </li>
        )}
      </ul>

      <Link href={showDischarged ? '/pacientes' : '/pacientes?altas=1'} className="text-label-md text-on-surface-variant hover:text-on-surface">
        {showDischarged ? 'Ver pacientes activos' : 'Ver dados de alta'}
      </Link>
    </section>
  );
}
