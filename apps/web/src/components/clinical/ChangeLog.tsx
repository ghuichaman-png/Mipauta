import { auditText } from '@/lib/auditText';
import { formatDateTime } from '@/lib/dates';

export interface ChangeLogRow {
  id: string;
  at: string;
  action: string;
  detail: Record<string, unknown> | null;
}

/** Registro de cambios de la ficha: qué cambió, quién y cuándo. */
export function ChangeLog({ rows, more }: { rows: ChangeLogRow[]; more: boolean }) {
  if (rows.length === 0) return <p className="text-body-md text-on-surface-variant">Aún no hay cambios registrados.</p>;
  return (
    <div className="flex flex-col gap-gutter-sm">
      <ol className="flex flex-col divide-y divide-outline-variant">
        {rows.map((r) => {
          const actor = typeof r.detail?.actor === 'string' ? r.detail.actor : null;
          return (
            <li key={r.id} className="flex flex-wrap items-baseline justify-between gap-x-gutter-md gap-y-1 py-gutter-sm">
              <span className="text-body-md text-on-surface">{auditText(r.action, r.detail)}</span>
              <span className="text-label-sm text-on-surface-variant">
                {actor ? `${actor} · ` : ''}
                {formatDateTime(r.at)}
              </span>
            </li>
          );
        })}
      </ol>
      {more && <p className="text-label-sm text-on-surface-variant">Se muestran los últimos 50 cambios.</p>}
    </div>
  );
}
