'use client';

import { formatDose, type DoseType, type Weekday } from '@app/shared';
import { useRouter } from 'next/navigation';
import { useMemo, useState } from 'react';
import { Button, Card, Chip, Input, Select } from '@/components/ui';
import { addDaysISO, formatShortDate } from '@/lib/dates';
import { createNextPlan } from './actions';

export interface PhaseItem {
  exercise_id: string;
  title: string;
  dose_type: DoseType;
  sets: number | null;
  reps: number | null;
  duration_seconds: number | null;
  hold_seconds: number | null;
  days: Weekday[];
  notes: string | null;
}

export interface ProtocolOption {
  id: string;
  name: string;
  phases: { id: string; name: string; weeks: number; items: PhaseItem[] }[];
}

interface Row extends PhaseItem {
  keep: boolean;
  /** Dosis en la pauta actual, para comparar. */
  now: string | null;
}

const DAYS: { value: Weekday; short: string; full: string }[] = [
  { value: 1, short: 'L', full: 'Lunes' },
  { value: 2, short: 'M', full: 'Martes' },
  { value: 3, short: 'X', full: 'Miércoles' },
  { value: 4, short: 'J', full: 'Jueves' },
  { value: 5, short: 'V', full: 'Viernes' },
  { value: 6, short: 'S', full: 'Sábado' },
  { value: 0, short: 'D', full: 'Domingo' },
];

const num = (s: string) => (s.trim() === '' ? null : Number(s));
const days = (start: string, end: string) => Math.round((Date.parse(end) - Date.parse(start)) / 86_400_000) + 1;

/**
 * Siguiente fase: parte de la pauta actual o de una fase de protocolo, deja ajustar la dosis de cada ejercicio
 * y la programa. Si empieza antes de que termine la actual, la actual termina el día antes.
 */
export function NextPhaseForm({
  patientId,
  current,
  protocols,
  earliestStart,
}: {
  patientId: string;
  /** Pauta de la que se copia (la vigente o la última), con sus ejercicios que siguen. */
  current: { start: string; end: string; items: PhaseItem[] } | null;
  protocols: ProtocolOption[];
  earliestStart: string;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const firstSource = current ? 'copia' : (protocols[0]?.phases[0]?.id ?? '');
  const [source, setSource] = useState(firstSource);
  const [start, setStart] = useState(earliestStart);
  const [endTouched, setEndTouched] = useState(false);
  const [end, setEnd] = useState(() => addDaysISO(earliestStart, 27));
  const [rows, setRows] = useState<Row[]>([]);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [pending, setPending] = useState(false);

  const phases = useMemo(() => new Map(protocols.flatMap((p) => p.phases.map((ph) => [ph.id, { ...ph, protocol: p.name }] as const))), [protocols]);
  const nowDose = useMemo(() => new Map((current?.items ?? []).map((i) => [i.exercise_id, formatDose(i)])), [current]);

  function rowsFor(src: string): Row[] {
    const base = src === 'copia' ? (current?.items ?? []) : (phases.get(src)?.items ?? []);
    return base.map((i) => ({ ...i, keep: true, now: nowDose.get(i.exercise_id) ?? null }));
  }
  function lengthFor(src: string): number {
    if (src === 'copia') return current ? days(current.start, current.end) : 28;
    return (phases.get(src)?.weeks ?? 4) * 7;
  }

  function openForm() {
    setSource(firstSource);
    setRows(rowsFor(firstSource));
    setStart(earliestStart);
    setEnd(addDaysISO(earliestStart, lengthFor(firstSource) - 1));
    setEndTouched(false);
    setErrors({});
    setOpen(true);
  }

  function changeSource(src: string) {
    setSource(src);
    setRows(rowsFor(src));
    if (!endTouched) setEnd(addDaysISO(start, lengthFor(src) - 1));
  }

  function changeStart(v: string) {
    setStart(v);
    if (!endTouched && v) setEnd(addDaysISO(v, lengthFor(source) - 1));
  }

  function patch(k: number, p: Partial<Row>) {
    setRows((rs) => rs.map((r, i) => (i === k ? { ...r, ...p } : r)));
  }

  async function save() {
    const kept = rows.filter((r) => r.keep);
    setPending(true);
    setErrors({});
    const r = await createNextPlan(patientId, {
      start_date: start,
      end_date: end,
      protocol_phase_id: source === 'copia' ? null : source,
      items: kept.map((x) => ({
        exercise_id: x.exercise_id,
        sets: x.sets ?? undefined,
        reps: x.reps ?? undefined,
        duration_seconds: x.duration_seconds ?? undefined,
        hold_seconds: x.hold_seconds ?? undefined,
        schedule: { kind: 'weekdays', days: x.days },
        notes: x.notes ?? undefined,
      })),
    });
    setPending(false);
    if (!r.ok) {
      setErrors(r.errors);
      return;
    }
    setOpen(false);
    router.refresh();
  }

  if (!current && protocols.length === 0) return null;
  if (!open) {
    return (
      <Button icon="trending_up" onClick={openForm}>
        Siguiente fase
      </Button>
    );
  }

  const endsCurrent = current && start <= current.end && start > current.start ? addDaysISO(start, -1) : null;
  const formError = errors._form ?? (errors.items || errors.protocol_phase_id ? 'Revisa la dosis y los días de cada ejercicio (al menos un día por ejercicio).' : null);

  return (
    <Card className="flex w-full flex-col gap-gutter-md">
      <h3 className="text-title-lg text-on-surface">Siguiente fase</h3>
      <div className="grid grid-cols-1 gap-gutter-md md:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_minmax(0,1fr)]">
        <Select label="Partir desde" value={source} onChange={(e) => changeSource(e.target.value)}>
          {current && <option value="copia">Copiar la pauta actual</option>}
          {protocols.map((p) => (
            <optgroup key={p.id} label={p.name}>
              {p.phases.map((ph) => (
                <option key={ph.id} value={ph.id}>
                  {ph.name} · {ph.weeks} {ph.weeks === 1 ? 'semana' : 'semanas'}
                </option>
              ))}
            </optgroup>
          ))}
        </Select>
        <Input label="Inicio" type="date" min={earliestStart} value={start} onChange={(e) => changeStart(e.target.value)} className="font-mono" error={errors.start_date} />
        <Input
          label="Término"
          type="date"
          min={start}
          value={end}
          onChange={(e) => {
            setEnd(e.target.value);
            setEndTouched(true);
          }}
          className="font-mono"
          error={errors.end_date}
        />
      </div>
      {endsCurrent && (
        <p className="text-label-md font-normal text-on-surface-variant">
          La pauta actual termina el {formatShortDate(endsCurrent, true)}. Lo que ya registró queda en la historia.
        </p>
      )}

      <div className="flex flex-col">
        <div className="hidden grid-cols-[28px_minmax(0,1.3fr)_90px_minmax(0,1.6fr)_minmax(0,1.3fr)] gap-gutter-sm pb-1 text-label-sm text-on-surface-variant md:grid">
          <span />
          <span>Ejercicio</span>
          <span>Ahora</span>
          <span>Nueva dosis</span>
          <span>Días</span>
        </div>
        {rows.map((r, k) => (
          <div
            key={`${r.exercise_id}-${k}`}
            className={`grid grid-cols-[28px_minmax(0,1fr)] items-center gap-x-gutter-sm gap-y-2 border-t-[1.5px] border-surface-container py-2.5 md:grid-cols-[28px_minmax(0,1.3fr)_90px_minmax(0,1.6fr)_minmax(0,1.3fr)] ${r.keep ? '' : 'opacity-50'}`}
          >
            <input type="checkbox" checked={r.keep} onChange={(e) => patch(k, { keep: e.target.checked })} aria-label={`Incluir ${r.title}`} className="h-5 w-5" />
            <span className="text-title-md text-on-surface">{r.title}</span>
            <span className="text-label-md font-normal text-on-surface-variant max-md:col-start-2">{r.now ? `Ahora ${r.now}` : 'Nuevo'}</span>
            <span className="flex flex-wrap items-center gap-1.5 max-md:col-start-2">
              <DoseInput label="Series" value={r.sets} onChange={(v) => patch(k, { sets: v })} disabled={!r.keep} />
              {r.dose_type === 'reps' && <DoseInput label="Reps" value={r.reps} onChange={(v) => patch(k, { reps: v })} disabled={!r.keep} />}
              {r.dose_type === 'tiempo' && <DoseInput label="Seg" value={r.duration_seconds} onChange={(v) => patch(k, { duration_seconds: v })} disabled={!r.keep} />}
              <DoseInput
                label={r.dose_type === 'sostener' ? 'Sostener (s)' : 'Pausa (s)'}
                value={r.hold_seconds}
                onChange={(v) => patch(k, { hold_seconds: v })}
                disabled={!r.keep}
              />
            </span>
            <span className="flex flex-wrap gap-1 max-md:col-start-2">
              {DAYS.map((d) => (
                <Chip
                  key={d.value}
                  selected={r.days.includes(d.value)}
                  aria-label={`${d.full}, ${r.title}`}
                  title={d.full}
                  disabled={!r.keep}
                  onClick={() => patch(k, { days: r.days.includes(d.value) ? r.days.filter((x) => x !== d.value) : [...r.days, d.value] })}
                >
                  {d.short}
                </Chip>
              ))}
            </span>
          </div>
        ))}
        {rows.length === 0 && <p className="py-2 text-body-md text-on-surface-variant">Esta fase no tiene ejercicios. Agrégalos en Protocolos o elige otra.</p>}
      </div>

      {formError && (
        <p role="alert" className="text-label-sm text-error-ink">
          {formError}
        </p>
      )}
      <div className="flex flex-wrap gap-gutter-sm">
        <Button disabled={pending || !rows.some((r) => r.keep)} onClick={save}>
          {pending ? 'Programando…' : 'Programar fase'}
        </Button>
        <Button variant="ghost" onClick={() => setOpen(false)}>
          Cancelar
        </Button>
      </div>
    </Card>
  );
}

function DoseInput({ label, value, onChange, disabled }: { label: string; value: number | null; onChange: (v: number | null) => void; disabled?: boolean }) {
  return (
    <label className="flex flex-col text-label-sm text-on-surface-variant">
      {label}
      <input
        type="number"
        min={0}
        max={3600}
        disabled={disabled}
        value={value ?? ''}
        onChange={(e) => onChange(num(e.target.value))}
        className="w-[72px] rounded-btn-sm bg-surface-container-low px-2 py-1.5 font-mono text-body-md text-on-surface shadow-[inset_0_0_0_1.5px_var(--color-outline-variant)]"
      />
    </label>
  );
}
