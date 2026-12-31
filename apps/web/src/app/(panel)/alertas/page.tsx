import { formatHoursWithout, SENSATIONS, treatmentWeek, type ClinicalAlert } from '@app/shared';
import Link from 'next/link';
import { chipClasses } from '@/components/ui';
import { countAlerts, filterAlerts, parseAlertFilter, sortAlerts, type AlertFilter } from '@/lib/alerts';
import { loadAlertData } from '@/lib/alertsData';
import { formatDateTime, formatShortDate, todayISO } from '@/lib/dates';
import { createClient } from '@/lib/supabase/server';
import { AlertCard, type AlertCardData } from './AlertCard';

const SENSATION_LABELS = new Map<string, string>(SENSATIONS.map((s) => [s.value, s.label]));

export default async function AlertasPage({ searchParams }: { searchParams: Promise<{ tipo?: string; revisadas?: string }> }) {
  const { tipo, revisadas } = await searchParams;
  const filter = parseAlertFilter(tipo);
  const showReviewed = revisadas === '1';

  const supabase = await createClient();
  const today = todayISO();
  const data = await loadAlertData(supabase, new Date(), today);
  const pool = showReviewed ? data.reviewed : data.open;
  const counts = countAlerts(pool);
  const visible = sortAlerts(filterAlerts(pool, filter));

  // Ejercicio afectado de las alertas de dolor: una consulta por tabla.
  const itemIds = [...new Set(visible.flatMap((a) => (a.kind === 'dolor' ? [a.planItemId] : [])))];
  const titleByItem = new Map<string, string>();
  if (itemIds.length) {
    const { data: items } = await supabase.from('plan_items').select('id, exercise_id').in('id', itemIds);
    const exIds = [...new Set((items ?? []).map((i) => i.exercise_id as string))];
    const { data: exs } = exIds.length ? await supabase.from('exercises').select('id, title').in('id', exIds) : { data: [] };
    const exTitle = new Map((exs ?? []).map((e) => [e.id as string, e.title as string]));
    for (const i of items ?? []) titleByItem.set(i.id as string, exTitle.get(i.exercise_id as string) ?? 'Ejercicio');
  }
  const completionById = new Map(data.inputs.flatMap((i) => i.completions.map((c) => [c.id, c] as const)));
  // Qué se hizo con cada alerta revisada.
  const reviewByKey = new Map<string, { action: string | null; note: string | null }>();
  if (showReviewed && visible.length) {
    const { data: rows } = await supabase.from('alert_reviews').select('alert_key, action, note').in('alert_key', visible.map((a) => a.key));
    for (const r of rows ?? []) reviewByKey.set(r.alert_key as string, { action: (r.action as string | null) ?? null, note: (r.note as string | null) ?? null });
  }

  const cards: AlertCardData[] = visible.flatMap((a) => {
    const p = data.patients.get(a.patientId);
    if (!p) return [];
    return [{ ...toCard(a, p, data.treatmentStart.get(a.patientId) ?? null, completionById, titleByItem, today, showReviewed), review: reviewByKey.get(a.key) ?? null }];
  });

  const href = (t: AlertFilter, rev = showReviewed) => {
    const q = new URLSearchParams();
    if (t !== 'todas') q.set('tipo', t);
    if (rev) q.set('revisadas', '1');
    const s = q.toString();
    return s ? `/alertas?${s}` : '/alertas';
  };
  const chips: { f: AlertFilter; label: string }[] = [
    { f: 'todas', label: 'Todas' },
    { f: 'dolor', label: 'Dolor alto' },
    { f: 'dolor_alza', label: 'Dolor en alza' },
    { f: 'sin_registro', label: 'Sin registro > 48h' },
    { f: 'adherencia_baja', label: 'Adherencia baja' },
  ];

  return (
    <section className="flex max-w-4xl flex-col gap-gutter-lg">
      <header className="flex flex-col gap-gutter-xs">
        <h1 className="font-headline text-headline-lg max-sm:text-[40px] text-on-surface">Bandeja de alertas</h1>
        <p className="text-body-md text-on-surface-variant">
          {showReviewed ? 'Alertas ya revisadas.' : 'Pacientes que necesitan tu atención. Marca cada alerta cuando la hayas revisado.'}
        </p>
      </header>

      <div className="flex flex-wrap items-center justify-between gap-gutter-md">
        <nav aria-label="Filtrar alertas" className="flex flex-wrap gap-gutter-sm">
          {chips.map((c) => (
            <Link key={c.f} href={href(c.f)} aria-current={filter === c.f ? 'true' : undefined} className={chipClasses(filter === c.f)}>
              {c.label} (<span className="font-mono">{counts[c.f]}</span>)
            </Link>
          ))}
        </nav>
        <Link href={href(filter, !showReviewed)} className="inline-flex min-h-10 items-center text-label-md text-on-surface-variant underline underline-offset-4 hover:text-on-surface hover:no-underline">
          {showReviewed ? 'Ver pendientes' : 'Ver revisadas'}
        </Link>
      </div>

      <ul className="flex flex-col gap-gutter-md">
        {cards.map((c) => (
          <li key={c.key}>
            <AlertCard alert={c} />
          </li>
        ))}
        {cards.length === 0 && (
          <li className="rounded-lg border-2 border-dashed border-outline-variant p-gutter-xl text-center text-body-md text-on-surface-variant">
            {showReviewed ? 'No hay alertas revisadas.' : 'Sin alertas pendientes'}
          </li>
        )}
      </ul>
    </section>
  );
}

function toCard(
  a: ClinicalAlert,
  p: { id: string; code: string; condition_label: string },
  start: string | null,
  completions: Map<string, { createdAt: string }>,
  titles: Map<string, string>,
  today: string,
  reviewed: boolean,
): Omit<AlertCardData, 'review'> {
  const week = start ? treatmentWeek(start, today) : null;
  const base = { key: a.key, patientId: p.id, code: p.code, condition: p.condition_label, week, reviewed };
  if (a.kind === 'dolor') {
    const created = completions.get(a.completionId)?.createdAt;
    return {
      ...base,
      kind: 'dolor',
      when: created ? formatDateTime(created) : formatShortDate(a.date),
      badge: { tone: 'error', label: `EVA ${a.pain} · ${a.severity === 'aguda' ? 'Dolor agudo' : 'Molestia alta'}` },
      exercise: titles.get(a.planItemId) ?? null,
      sensations: a.sensations.map((s) => SENSATION_LABELS.get(s) ?? s),
      note: a.note,
    };
  }
  if (a.kind === 'dolor_alza') {
    return {
      ...base,
      kind: 'dolor_alza',
      when: formatShortDate(a.date),
      badge: { tone: 'warning', label: `EVA ${a.values.join(' → ')}` },
      exercise: null,
      sensations: [],
      note: null,
    };
  }
  if (a.kind === 'adherencia_baja') {
    return {
      ...base,
      kind: 'adherencia_baja',
      when: `desde ${formatShortDate(a.since)}`,
      badge: { tone: 'warning', label: `${a.done} de ${a.scheduled} sesiones · 7 días` },
      exercise: null,
      sensations: [],
      note: null,
    };
  }
  return {
    ...base,
    kind: 'sin_registro',
    when: formatDateTime(a.lastActivity),
    badge: { tone: 'warning', label: formatHoursWithout(a.hoursWithout) },
    exercise: null,
    sensations: [],
    note: null,
  };
}
