import { SENSATIONS } from '@app/shared';
import { Badge, Card, type BadgeTone } from '@/components/ui';
import { formatDateTime } from '@/lib/dates';

export interface SensationRow {
  id: string;
  createdAt: string;
  exercise: string;
  pain: number | null;
  sensations: string[];
  note: string | null;
}

const LABELS = new Map<string, string>(SENSATIONS.map((s) => [s.value, s.label]));

export function painTone(pain: number): { tone: BadgeTone; label: string } {
  if (pain >= 7) return { tone: 'error', label: 'Dolor agudo' };
  if (pain >= 6) return { tone: 'error', label: 'Molestia alta' };
  if (pain >= 4) return { tone: 'warning', label: 'Molestia moderada' };
  return { tone: 'success', label: 'Sin molestia relevante' };
}

export function RecentSensations({ rows }: { rows: SensationRow[] }) {
  if (rows.length === 0) {
    return <p className="text-body-md text-on-surface-variant">Aún no hay registros del paciente.</p>;
  }
  return (
    <ul className="flex flex-col gap-gutter-sm">
      {rows.map((r) => {
        const p = r.pain === null ? null : painTone(r.pain);
        return (
          <li key={r.id}>
            <Card className="flex flex-col gap-gutter-xs p-gutter-md">
              <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
                <span className="font-mono text-mono-md text-on-surface-variant">{formatDateTime(r.createdAt)}</span>
                {p && r.pain !== null && (
                  <Badge tone={p.tone}>
                    EVA <span className="mx-1 font-mono">{r.pain}</span> · {p.label}
                  </Badge>
                )}
              </div>
              <span className="text-title-md text-on-surface">{r.exercise}</span>
              {r.sensations.length > 0 && (
                <ul className="flex flex-wrap gap-gutter-xs">
                  {r.sensations.map((s) => (
                    <li key={s}>
                      <Badge tone="neutral">{LABELS.get(s) ?? s}</Badge>
                    </li>
                  ))}
                </ul>
              )}
              {r.note && <p className="text-body-md italic text-on-surface-variant">«{r.note}»</p>}
            </Card>
          </li>
        );
      })}
    </ul>
  );
}
