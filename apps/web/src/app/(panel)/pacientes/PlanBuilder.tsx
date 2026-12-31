'use client';

import { doseParts, formatDays, formatDose, type DoseType, type Weekday } from '@app/shared';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Badge, Button, Card, Chip, Icon, Input, MediaThumb, Textarea } from '@/components/ui';
import type { PlanItemRow } from '@/lib/db';
import { addProtocolItem, removeProtocolItem, reorderProtocolItems, updateProtocolItem } from '../protocolos/actions';
import { addPlanItem, removePlanItem, reorderPlanItems, updatePlanItem } from './actions';

/** Lo que el armador necesita de cada ejercicio: sirve para una pauta y para una fase de protocolo. */
export type BuilderItem = Pick<PlanItemRow, 'id' | 'exercise_id' | 'sets' | 'reps' | 'duration_seconds' | 'hold_seconds' | 'schedule' | 'notes' | 'position'>;

const API = {
  plan: { add: addPlanItem, update: updatePlanItem, remove: removePlanItem, reorder: reorderPlanItems },
  protocol: { add: addProtocolItem, update: updateProtocolItem, remove: removeProtocolItem, reorder: reorderProtocolItems },
};

export interface ExerciseOption {
  id: string;
  title: string;
  body_region: string | null;
  media_type?: 'video_upload' | 'video_link' | 'image' | null;
  media_url?: string | null;
  active: boolean;
  dose_type: DoseType;
  default_sets: number | null;
  default_reps: number | null;
  default_duration_seconds: number | null;
  hold_seconds: number | null;
}

// Lunes a domingo (valor 0 = domingo, como en @app/shared).
const DAYS: { value: Weekday; short: string; full: string }[] = [
  { value: 1, short: 'L', full: 'Lunes' },
  { value: 2, short: 'M', full: 'Martes' },
  { value: 3, short: 'X', full: 'Miércoles' },
  { value: 4, short: 'J', full: 'Jueves' },
  { value: 5, short: 'V', full: 'Viernes' },
  { value: 6, short: 'S', full: 'Sábado' },
  { value: 0, short: 'D', full: 'Domingo' },
];

interface Draft {
  exerciseId: string | null;
  sets: string;
  reps: string;
  duration: string;
  hold: string;
  days: Weekday[];
  notes: string;
}

const EMPTY: Draft = { exerciseId: null, sets: '', reps: '', duration: '', hold: '', days: [1, 3, 5], notes: '' };

const toNum = (s: string) => (s.trim() === '' ? undefined : Number(s));

type DoseField = 'reps' | 'duration' | 'hold';
/** Campos de cada tipo de dosis, además de las series. */
const DOSE_FIELDS: Record<DoseType, DoseField[]> = { reps: ['reps', 'hold'], tiempo: ['duration'], sostener: ['hold'] };

export function PlanBuilder({
  planId,
  items,
  exercises,
  todayStatus,
  rates,
  mode = 'current',
  previous = {},
  ended = [],
  kind = 'plan',
  readOnlyNote = 'Pauta terminada: queda como historia y no se edita.',
}: {
  /** Pauta (kind plan) o fase de protocolo (kind protocol) a la que pertenecen los ejercicios. */
  planId: string;
  items: BuilderItem[];
  exercises: ExerciseOption[];
  /** Solo ítems programados hoy: 'hecho' | 'pendiente'. */
  todayStatus?: Record<string, 'hecho' | 'pendiente'>;
  /** Cumplimiento por ítem (0–1) en los últimos 14 días; null si no estuvo programado. */
  rates?: Record<string, number | null>;
  /** past: pauta terminada, solo lectura (su historia no se cambia). */
  mode?: 'past' | 'current' | 'future';
  /** Por ítem: de dónde viene (ej. "Desde 18 dic · antes 3×10"). */
  previous?: Record<string, string>;
  /** Ejercicios que se terminaron en esta pauta (quedan en la historia). */
  ended?: { id: string; title: string; dose: string; until: string }[];
  kind?: 'plan' | 'protocol';
  readOnlyNote?: string;
}) {
  const readOnly = mode === 'past';
  const api = API[kind];
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState<Draft>(EMPTY);
  const [search, setSearch] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [pending, setPending] = useState(false);
  // Al editar: números que el ítem ya tenía. Se muestran aunque no sean del tipo del ejercicio, para no esconderlos.
  const [kept, setKept] = useState<DoseField[]>([]);

  const byId = new Map(exercises.map((e) => [e.id, e]));
  const sorted = [...items].sort((a, b) => a.position - b.position);
  const needle = search.trim().toLowerCase();
  const matches = exercises.filter(
    (e) => e.active && (!needle || e.title.toLowerCase().includes(needle) || (e.body_region ?? '').toLowerCase().includes(needle)),
  );

  function openAdd() {
    setEditingId(null);
    setKept([]);
    setDraft(EMPTY);
    setSearch('');
    setErrors({});
    setOpen(true);
  }

  function openEdit(item: BuilderItem) {
    setEditingId(item.id);
    setKept([...(item.reps ? ['reps' as const] : []), ...(item.duration_seconds ? ['duration' as const] : []), ...(item.hold_seconds ? ['hold' as const] : [])]);
    setDraft({
      exerciseId: item.exercise_id,
      sets: item.sets?.toString() ?? '',
      reps: item.reps?.toString() ?? '',
      duration: item.duration_seconds?.toString() ?? '',
      hold: item.hold_seconds?.toString() ?? '',
      days: item.schedule.days,
      notes: item.notes ?? '',
    });
    setErrors({});
    setOpen(true);
  }

  function pick(e: ExerciseOption) {
    const fields = DOSE_FIELDS[e.dose_type];
    const value = (f: DoseField, n: number | null) => (fields.includes(f) ? (n?.toString() ?? '') : '');
    setDraft((d) => ({
      ...d,
      exerciseId: e.id,
      sets: e.default_sets?.toString() ?? '',
      reps: value('reps', e.default_reps),
      duration: value('duration', e.default_duration_seconds),
      hold: value('hold', e.hold_seconds),
    }));
  }

  function toggleDay(day: Weekday) {
    setDraft((d) => ({ ...d, days: d.days.includes(day) ? d.days.filter((x) => x !== day) : [...d.days, day] }));
  }

  async function run(fn: () => Promise<{ ok: boolean; errors?: Record<string, string> }>) {
    setPending(true);
    const r = await fn();
    setPending(false);
    if (!r.ok) {
      setErrors(r.errors ?? {});
      return false;
    }
    setErrors({});
    router.refresh();
    return true;
  }

  async function save() {
    if (!draft.exerciseId) {
      setErrors({ exercise_id: 'Elige un ejercicio de la biblioteca' });
      return;
    }
    const input = {
      exercise_id: draft.exerciseId,
      sets: toNum(draft.sets),
      reps: toNum(draft.reps),
      duration_seconds: toNum(draft.duration),
      hold_seconds: toNum(draft.hold),
      schedule: { kind: 'weekdays' as const, days: draft.days },
      notes: draft.notes.trim() || undefined,
    };
    setErrors({});
    const ok = await run(() => (editingId ? api.update(editingId, input) : api.add(planId, input)));
    if (ok) setOpen(false);
  }

  async function move(index: number, delta: -1 | 1) {
    const ids = sorted.map((i) => i.id);
    const target = index + delta;
    if (target < 0 || target >= ids.length) return;
    [ids[index], ids[target]] = [ids[target]!, ids[index]!];
    await run(() => api.reorder(planId, ids));
  }

  const selected = draft.exerciseId ? byId.get(draft.exerciseId) : null;
  const doseType = selected?.dose_type ?? 'reps';
  const shows = (f: DoseField) => DOSE_FIELDS[doseType].includes(f) || kept.includes(f);

  return (
    <div className="flex flex-col gap-gutter-md">
      <ul className="flex flex-col">
        {sorted.map((item, index) => {
          const ex = byId.get(item.exercise_id);
          return (
            <li
              key={item.id}
              className="grid grid-cols-[88px_minmax(0,1fr)_auto] items-center gap-x-gutter-md gap-y-2 border-b-[1.5px] border-surface-container py-2.5 sm:grid-cols-[88px_84px_minmax(0,1fr)_64px_auto]"
            >
              <MediaThumb
                mediaType={ex?.media_type}
                mediaUrl={ex?.media_url}
                region={ex?.body_region}
                className="rounded-btn-sm"
              />
              <span className="flex flex-col gap-1 max-sm:hidden" aria-label={formatDose(item)}>
                <span className="font-display text-[36px] leading-none tabular-nums text-on-surface">{doseParts(item).big}</span>
                {doseParts(item).small && (
                  <span className="text-label-sm font-normal text-on-surface-variant">{doseParts(item).small}</span>
                )}
              </span>
              <div className="flex min-w-0 flex-col gap-gutter-xs">
                <span className="flex flex-wrap items-center gap-gutter-sm">
                  <span className="text-title-md text-on-surface">{ex?.title ?? 'Ejercicio'}</span>
                  {todayStatus?.[item.id] && (
                    <Badge tone={todayStatus[item.id] === 'hecho' ? 'success' : 'neutral'}>
                      {todayStatus[item.id] === 'hecho' ? 'Hecho hoy' : 'Pendiente hoy'}
                    </Badge>
                  )}
                </span>
                <span className="font-display text-[28px] leading-none tabular-nums text-on-surface sm:hidden" aria-label={formatDose(item)}>
                  {doseParts(item).big}
                  {doseParts(item).small && (
                    <span className="ml-2 font-body text-label-sm font-normal text-on-surface-variant">{doseParts(item).small}</span>
                  )}
                </span>
                <span className="text-label-md font-normal text-on-surface-variant">{formatDays(item.schedule.days)}</span>
                {previous[item.id] && <span className="text-label-sm font-normal text-on-surface-variant">{previous[item.id]}</span>}
                {item.notes && <span className="text-label-sm font-normal text-on-surface-variant">{item.notes}</span>}
              </div>
              {rates && (
                <span
                  className={`text-right font-display text-[34px] leading-none max-sm:hidden ${
                    rates[item.id] != null && rates[item.id]! < 0.8 ? 'text-error-ink' : 'text-on-surface'
                  }`}
                  aria-label="Cumplimiento"
                >
                  {rates[item.id] == null ? '—' : `${Math.round(rates[item.id]! * 100)}%`}
                </span>
              )}
              {!readOnly && (
              <div className="flex shrink-0 items-center gap-0.5 max-sm:col-span-3 max-sm:justify-end">
                <IconButton label="Subir" icon="arrow_upward" disabled={pending || index === 0} onClick={() => move(index, -1)} />
                <IconButton label="Bajar" icon="arrow_downward" disabled={pending || index === sorted.length - 1} onClick={() => move(index, 1)} />
                <IconButton label="Editar" icon="edit" disabled={pending} onClick={() => openEdit(item)} />
                <IconButton
                  label="Quitar"
                  icon="delete"
                  disabled={pending}
                  onClick={() => {
                    const ask =
                      kind === 'plan'
                        ? '¿Quitar este ejercicio de la pauta? Si ya tiene registros, queda en la historia y deja de programarse desde hoy.'
                        : '¿Quitar este ejercicio de la fase? Las pautas ya creadas desde ella no cambian.';
                    if (window.confirm(ask)) {
                      void run(() => api.remove(item.id));
                    }
                  }}
                />
              </div>
              )}
            </li>
          );
        })}
        {sorted.length === 0 && (
          <li className="rounded-lg border-2 border-dashed border-outline-variant p-gutter-lg text-center text-body-md text-on-surface-variant">
            {kind === 'plan' ? 'La pauta aún no tiene ejercicios.' : 'La fase aún no tiene ejercicios.'}
          </li>
        )}
      </ul>

      {ended.length > 0 && (
        <div className="flex flex-col gap-1">
          <span className="text-label-md text-on-surface-variant">Terminados en esta pauta</span>
          <ul className="flex flex-col gap-0.5">
            {ended.map((e) => (
              <li key={e.id} className="text-label-sm font-normal text-on-surface-variant">
                {e.title} · {e.dose} · hasta el {e.until}
              </li>
            ))}
          </ul>
        </div>
      )}

      {!open && errors._form && (
        <p role="alert" className="text-label-sm text-error-ink">
          {errors._form}
        </p>
      )}

      {readOnly && readOnlyNote && <p className="text-label-md font-normal text-on-surface-variant">{readOnlyNote}</p>}

      {!open && !readOnly && (
        <div>
          <Button icon="add" onClick={openAdd}>
            Añadir ejercicio
          </Button>
        </div>
      )}

      {open && (
        <Card className="flex flex-col gap-gutter-md">
          <div className="flex items-center justify-between gap-gutter-sm">
            <h3 className="text-title-lg text-on-surface">{editingId ? (kind === 'plan' ? 'Editar ejercicio de la pauta' : 'Editar ejercicio de la fase') : kind === 'plan' ? 'Programar nuevo ejercicio en pauta' : 'Añadir ejercicio a la fase'}</h3>
            <IconButton label="Cerrar formulario" icon="close" onClick={() => setOpen(false)} />
          </div>

          {!editingId && (
            <div className="flex flex-col gap-gutter-sm">
              <Input
                aria-label="Buscar ejercicio"
                type="search"
                placeholder="Buscar en la biblioteca por nombre o zona..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
              <ul className="flex max-h-48 flex-col gap-1 overflow-y-auto">
                {matches.map((e) => (
                  <li key={e.id}>
                    <button
                      type="button"
                      onClick={() => pick(e)}
                      aria-pressed={draft.exerciseId === e.id}
                      className={`flex w-full items-center justify-between gap-gutter-sm min-h-11 rounded-btn-sm px-gutter-md py-2 text-left text-body-md transition-colors duration-[120ms] ${
                        draft.exerciseId === e.id ? 'bg-primary text-on-primary' : 'bg-surface-container-low hover:bg-surface-container'
                      }`}
                    >
                      <span>{e.title}</span>
                      {e.body_region && <Badge tone="neutral">{e.body_region}</Badge>}
                    </button>
                  </li>
                ))}
                {matches.length === 0 && <li className="px-gutter-md py-2 text-body-md text-on-surface-variant">Sin resultados en la biblioteca.</li>}
              </ul>
              {errors.exercise_id && (
                <p role="alert" className="text-label-sm text-error-ink">
                  {errors.exercise_id}
                </p>
              )}
            </div>
          )}
          {selected && <p className="text-label-lg text-on-surface">{selected.title}</p>}

          <div className="grid grid-cols-2 gap-gutter-md 2xl:grid-cols-4">
            <Input label="Series" type="number" min={1} max={50} className="font-mono" value={draft.sets} onChange={(e) => setDraft({ ...draft, sets: e.target.value })} error={errors.sets} />
            {shows('reps') && (
              <Input label="Repeticiones" type="number" min={1} max={50} className="font-mono" value={draft.reps} onChange={(e) => setDraft({ ...draft, reps: e.target.value })} error={errors.reps} />
            )}
            {shows('duration') && (
              <Input label="Segundos por serie" type="number" min={0} max={3600} className="font-mono" value={draft.duration} onChange={(e) => setDraft({ ...draft, duration: e.target.value })} error={errors.duration_seconds} />
            )}
            {shows('hold') && (
              <Input label={doseType === 'sostener' ? 'Sostener (s)' : 'Pausa (s)'} type="number" min={0} max={3600} className="font-mono" value={draft.hold} onChange={(e) => setDraft({ ...draft, hold: e.target.value })} error={errors.hold_seconds} />
            )}
          </div>

          <fieldset className="flex flex-col gap-gutter-xs">
            <legend className="mb-gutter-xs text-label-md text-on-surface-variant">Días de la semana</legend>
            <div className="flex flex-wrap gap-gutter-sm">
              {DAYS.map((d) => (
                <Chip key={d.value} selected={draft.days.includes(d.value)} aria-label={d.full} title={d.full} onClick={() => toggleDay(d.value)}>
                  {d.short}
                </Chip>
              ))}
            </div>
            {errors.schedule && (
              <p role="alert" className="text-label-sm text-error-ink">
                Elige al menos un día
              </p>
            )}
          </fieldset>

          {editingId && kind === 'plan' && mode === 'current' && (
            <p className="text-label-sm font-normal text-on-surface-variant">
              Si cambias días o dosis, el cambio vale desde hoy (o mañana, si ya lo registró hoy) y lo anterior queda en la historia.
            </p>
          )}

          <Textarea label="Notas" rows={2} maxLength={200} value={draft.notes} onChange={(e) => setDraft({ ...draft, notes: e.target.value })} error={errors.notes} hint="No escribas nombres ni datos personales." />

          {errors._form && (
            <p role="alert" className="text-label-sm text-error-ink">
              {errors._form}
            </p>
          )}
          <div className="flex gap-gutter-sm">
            <Button disabled={pending} onClick={save}>
              {pending ? 'Guardando…' : editingId ? 'Guardar cambios' : kind === 'plan' ? 'Añadir a la pauta' : 'Añadir a la fase'}
            </Button>
            <Button variant="ghost" onClick={() => setOpen(false)}>
              Cancelar
            </Button>
          </div>
        </Card>
      )}
    </div>
  );
}

function IconButton({ label, icon, disabled, onClick }: { label: string; icon: string; disabled?: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={onClick}
      className="inline-flex h-10 w-10 items-center justify-center rounded-btn-sm text-on-surface-variant transition-colors duration-[120ms] hover:bg-surface-container hover:text-on-surface disabled:pointer-events-none disabled:opacity-40"
    >
      <Icon name={icon} size={18} />
    </button>
  );
}
