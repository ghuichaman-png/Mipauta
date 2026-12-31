import { doseParts, formatDose, itemsForDate, patientSummary, treatmentWeek, weekStatus } from '@app/shared';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { PatientHeading } from '@/components/names/PatientHeading';
import { Badge, Card } from '@/components/ui';
import { getCurrentMember } from '@/lib/currentMember';
import { AdherenceBadge } from '@/components/clinical/AdherenceBadge';
import { CameraSummary } from '@/components/clinical/CameraSummary';
import { ChangeLog, type ChangeLogRow } from '@/components/clinical/ChangeLog';
import { DailyBars } from '@/components/clinical/DailyBars';
import { MetricCard } from '@/components/clinical/MetricCard';
import { PainChart } from '@/components/clinical/PainChart';
import { RecentSensations } from '@/components/clinical/RecentSensations';
import { TreatmentHistory } from '@/components/clinical/TreatmentHistory';
import { WeeklyCompliance, type DayState } from '@/components/clinical/WeeklyCompliance';
import { dayProgress, itemRates, loadClinicalData } from '@/lib/clinicalData';
import { addDaysISO, formatDateTime, formatShortDate, mondayOf, todayISO } from '@/lib/dates';
import { earliestEnd, earliestNextStart } from '@/lib/planChanges';
import { summarizeCamera } from '@/lib/cameraSummary';
import { phaseSummaries, treatmentWeeks } from '@/lib/treatmentHistory';
import type { PatientRow, PlanItemRow, PlanRow } from '@/lib/db';
import { createClient } from '@/lib/supabase/server';
import { LinkDevice } from '../LinkDevice';
import { NewPlanForm } from '../NewPlanForm';
import { NextPhaseForm, type PhaseItem, type ProtocolOption } from '../NextPhaseForm';
import { PainThreshold } from '../PainThreshold';
import { PatientActions } from '../PatientActions';
import { PlanDates } from '../PlanDates';
import { PlanBuilder, type ExerciseOption } from '../PlanBuilder';
import { loadOwnerNames } from '../loaders';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function PacienteFichaPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ q?: string; altas?: string; pauta?: string }>;
}) {
  const { id } = await params;
  const { pauta } = await searchParams;
  if (!UUID.test(id)) notFound();

  const supabase = await createClient();
  const member = await getCurrentMember(supabase);
  const { data: all } = await supabase.from('patients').select('*').order('created_at', { ascending: false });
  const patients = (all ?? []) as PatientRow[];
  const patient = patients.find((p) => p.id === id);
  if (!patient) notFound();

  const isManager = member?.role === 'coordinador' || member?.role === 'admin';
  const ownerNames = await loadOwnerNames(supabase, member?.role);
  let assignees: { id: string; name: string }[] | undefined;
  if (isManager) {
    const { data: team } = await supabase.from('team_members').select('user_id, display_name, role, active').order('display_name');
    assignees = (team ?? [])
      .filter((m) => m.active && m.role !== 'jefatura')
      .map((m) => ({ id: m.user_id as string, name: m.display_name as string }));
  }

  const { data: planRows } = await supabase.from('plans').select('*').eq('patient_id', id).order('start_date', { ascending: false });
  const plans = (planRows ?? []) as PlanRow[];
  const today = todayISO();
  // Pauta que incluye hoy; la que se muestra en el armador es la elegida en la historia, o la de hoy, o la próxima, o la última.
  const todayPlan = plans.find((p) => p.start_date <= today && today <= p.end_date) ?? null;
  const nextPlan = [...plans].reverse().find((p) => p.start_date > today) ?? null;
  const current = (pauta && plans.find((p) => p.id === pauta)) || todayPlan || nextPlan || plans[0] || null;
  const mode: 'past' | 'current' | 'future' = !current ? 'current' : current.end_date < today ? 'past' : current.start_date > today ? 'future' : 'current';
  const isCurrent = mode === 'current';

  // Todos los ítems de todas las pautas (historia) y la biblioteca para títulos y el armador.
  const planIds = plans.map((p) => p.id);
  const [{ data: itemRows }, { data: exRows }] = await Promise.all([
    planIds.length
      ? supabase.from('plan_items').select('*').in('plan_id', planIds).order('position')
      : Promise.resolve({ data: [] as PlanItemRow[] }),
    supabase.from('exercises').select('id, title, body_region, media_type, media_url, active, dose_type, default_sets, default_reps, default_duration_seconds, hold_seconds').order('title'),
  ]);
  const allItems = (itemRows ?? []) as PlanItemRow[];
  const exercises = (exRows ?? []) as ExerciseOption[];
  const exerciseTitle = new Map(exercises.map((e) => [e.id, e.title]));
  const itemTitle = new Map(allItems.map((i) => [i.id, exerciseTitle.get(i.exercise_id) ?? 'Ejercicio']));
  const itemById = new Map(allItems.map((i) => [i.id, i]));

  // Ítems del armador: en la vigente, los que siguen (o empiezan) desde hoy; los terminados van aparte.
  // Una versión que iba a empezar después del término nunca rigió: no se muestra.
  const planItems = current ? allItems.filter((i) => i.plan_id === current.id && (!i.active_from || i.active_from <= current.end_date)) : [];
  const isEnded = (i: PlanItemRow) => mode === 'current' && !!i.active_until && i.active_until < today;
  const replacedIds = new Set(planItems.flatMap((i) => (i.replaces_id ? [i.replaces_id] : [])));
  const items = planItems.filter((i) => !isEnded(i));
  const ended = planItems
    .filter((i) => isEnded(i) && !replacedIds.has(i.id))
    .map((i) => ({ id: i.id, title: itemTitle.get(i.id) ?? 'Ejercicio', dose: formatDose(i), until: formatShortDate(i.active_until!) }));
  const previous: Record<string, string> = {};
  for (const i of items) {
    const prev = i.replaces_id ? itemById.get(i.replaces_id) : undefined;
    if (prev && i.active_from) {
      const before = doseParts(prev);
      previous[i.id] = `Desde ${formatShortDate(i.active_from)} · antes ${before.big}${before.small ? ` ${before.small}` : ''}`;
    } else if (i.active_from && current && i.active_from > current.start_date) {
      previous[i.id] = `Desde ${formatShortDate(i.active_from)}`;
    }
  }

  // Métricas: todas las pautas del paciente desde el inicio del tratamiento (también si está de alta).
  const treatmentStart = plans.length ? plans[plans.length - 1]!.start_date : patient.created_at.slice(0, 10);
  const daysSinceStart = Math.round((Date.parse(today) - Date.parse(treatmentStart)) / 86_400_000) + 1;
  const historyDays = Math.min(Math.max(daysSinceStart, 28), 400);
  const { inputs } = await loadClinicalData(supabase, [patient], today, { historyDays, includeInactive: true });
  const clinical = inputs[0] ?? null;
  const summary = clinical ? patientSummary(clinical, today) : null;
  const doneToday = new Set(
    (clinical?.completions ?? []).filter((c) => c.date === today && c.status === 'hecho').map((c) => c.planItemId),
  );
  const todayStatus: Record<string, 'hecho' | 'pendiente'> = {};
  if (clinical?.plan) {
    for (const i of itemsForDate(clinical.plan.items, today)) todayStatus[i.id] = doneToday.has(i.id) ? 'hecho' : 'pendiente';
  }
  // Semana en curso con todas las pautas: si cambió de pauta a mitad de semana, los días anteriores salen con lo que hizo.
  const weekDays: { date: string; state: DayState }[] =
    clinical?.plan && todayPlan
      ? weekStatus(clinical.plan.items, clinical.completions, mondayOf(today), today).map((d) => {
          if (d.state === 'pendiente') return { date: d.date, state: d.date === today ? ('hoy' as const) : ('programado' as const) };
          if (d.state === 'hecho' || d.state === 'parcial' || d.state === 'omitido' || d.state === 'descanso') return { date: d.date, state: d.state };
          return { date: d.date, state: 'programado' as const };
        })
      : [];
  // Lo que midió la cámara (solo registros con mediciones) y el registro de cambios de la ficha.
  const itemIds = allItems.map((i) => i.id);
  const [{ data: camRows }, { data: logRows }] = await Promise.all([
    itemIds.length
      ? supabase
          .from('completions')
          .select('plan_item_id, session_date, camera_metrics')
          .in('plan_item_id', itemIds)
          .not('camera_metrics', 'is', null)
          .order('session_date', { ascending: false })
          .limit(200)
      : Promise.resolve({ data: [] as { plan_item_id: string; session_date: string; camera_metrics: unknown }[] }),
    supabase.from('audit_log').select('id, at, action, detail').eq('patient_id', patient.id).order('at', { ascending: false }).limit(51),
  ]);
  const camera = summarizeCamera(
    (camRows ?? []).map((r) => ({
      date: r.session_date as string,
      exercise: itemTitle.get(r.plan_item_id as string) ?? 'Ejercicio',
      metrics: r.camera_metrics,
    })),
  );
  const changeLog = ((logRows ?? []) as ChangeLogRow[]).slice(0, 50);
  const moreChanges = (logRows ?? []).length > 50;
  const recent = [...(clinical?.completions ?? [])]
    .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1))
    .slice(0, 10)
    .map((c) => ({
      id: c.id,
      createdAt: c.createdAt,
      exercise: itemTitle.get(c.planItemId) ?? 'Ejercicio',
      pain: c.pain ?? null,
      sensations: c.sensations,
      note: c.note,
    }));

  const days = clinical ? dayProgress(clinical, today) : [];
  const rates = clinical ? Object.fromEntries(itemRates(clinical, today)) : undefined;
  const painPoints = (clinical?.completions ?? [])
    .filter((c) => c.pain !== null && c.pain !== undefined)
    .slice(-14)
    .map((c) => ({ date: c.date, pain: c.pain as number }));

  const week = treatmentWeek(treatmentStart, today);
  const completionsAll = clinical?.completions ?? [];
  const phases = phaseSummaries(plans, allItems, completionsAll, today);
  const weeks = treatmentWeeks(plans, allItems, completionsAll, treatmentStart, today);
  const lastCompletionOf = (planId: string) => {
    const ids = new Set(allItems.filter((i) => i.plan_id === planId).map((i) => i.id));
    return completionsAll.filter((c) => ids.has(c.planItemId)).reduce<string | null>((m, c) => (m === null || c.date > m ? c.date : m), null);
  };
  const latestEnd = plans.reduce<string | null>((m, p) => (m === null || p.end_date > m ? p.end_date : m), null);
  const nextStart = latestEnd && latestEnd >= today ? addDaysISO(latestEnd, 1) : today;

  // Siguiente fase: copia de la pauta vigente (o la última) y protocolos activos.
  const doseType = new Map(exercises.map((e) => [e.id, e.dose_type]));
  const toPhaseItem = (i: Pick<PlanItemRow, 'exercise_id' | 'sets' | 'reps' | 'duration_seconds' | 'hold_seconds' | 'schedule' | 'notes'>): PhaseItem => ({
    exercise_id: i.exercise_id,
    title: exerciseTitle.get(i.exercise_id) ?? 'Ejercicio',
    dose_type: doseType.get(i.exercise_id) ?? 'reps',
    sets: i.sets,
    reps: i.reps,
    duration_seconds: i.duration_seconds,
    hold_seconds: i.hold_seconds,
    days: i.schedule.days,
    notes: i.notes,
  });
  const copyFrom = todayPlan ?? (nextPlan ? null : (plans[0] ?? null));
  let copySource: { start: string; end: string; items: PhaseItem[] } | null = null;
  if (copyFrom) {
    const ref = copyFrom.end_date < today ? copyFrom.end_date : today;
    const candidates = allItems.filter(
      (i) => i.plan_id === copyFrom.id && (!i.active_until || i.active_until >= ref) && (!i.active_from || i.active_from <= copyFrom.end_date),
    );
    const replaced = new Set(candidates.flatMap((i) => (i.replaces_id ? [i.replaces_id] : [])));
    copySource = {
      start: copyFrom.start_date,
      end: copyFrom.end_date,
      items: candidates.filter((i) => !replaced.has(i.id)).sort((a, b) => a.position - b.position).map(toPhaseItem),
    };
  }
  let protocolOptions: ProtocolOption[] = [];
  if (patient.active && !nextPlan) {
    const { data: prs } = await supabase.from('protocols').select('id, name').eq('active', true).order('name');
    const prIds = (prs ?? []).map((p) => p.id as string);
    const { data: phs } = prIds.length
      ? await supabase.from('protocol_phases').select('id, protocol_id, name, weeks, position').in('protocol_id', prIds).order('position')
      : { data: [] };
    const phIds = (phs ?? []).map((p) => p.id as string);
    const { data: pis } = phIds.length ? await supabase.from('protocol_items').select('*').in('phase_id', phIds).order('position') : { data: [] };
    protocolOptions = (prs ?? []).map((pr) => ({
      id: pr.id as string,
      name: pr.name as string,
      phases: (phs ?? [])
        .filter((ph) => ph.protocol_id === pr.id)
        .map((ph) => ({
          id: ph.id as string,
          name: ph.name as string,
          weeks: ph.weeks as number,
          items: (pis ?? []).filter((it) => it.phase_id === ph.id).map((it) => toPhaseItem(it as PlanItemRow)),
        })),
    })).filter((p) => p.phases.length > 0);
  }
  const nextStartMin = earliestNextStart(
    plans.map((p) => ({ id: p.id, start: p.start_date, end: p.end_date, lastCompletion: lastCompletionOf(p.id) })),
    today,
  );

  const lastRecord = recent[0];

  return (
    <div className="mx-auto flex max-w-[1240px] flex-col gap-gutter-md">
      <Link href="/pacientes" className="inline-flex min-h-10 items-center self-start text-label-md text-on-surface-variant underline underline-offset-4 hover:text-on-surface hover:no-underline">
        Volver a la lista
      </Link>

      <div className="overflow-hidden rounded-lg border border-outline-variant bg-surface-container-lowest">
        <header className="on-signal flex flex-wrap items-end justify-between gap-gutter-md bg-signal px-gutter-lg py-gutter-lg text-on-signal sm:px-gutter-xl">
          <div className="flex flex-col gap-gutter-sm">
            <PatientHeading id={patient.id} code={patient.code} />
            <ul className="flex flex-wrap gap-gutter-sm text-label-md">
              <li className="rounded-btn-sm bg-ink/15 px-2.5 py-1">{patient.condition_label}</li>
              {week && (
                <li className="rounded-btn-sm bg-ink/15 px-2.5 py-1">
                  Semana <span className="font-mono">{week}</span>
                </li>
              )}
              {ownerNames?.get(patient.owner_id) && <li className="rounded-btn-sm bg-ink/15 px-2.5 py-1">Tratante: {ownerNames.get(patient.owner_id)}</li>}
              {summary?.linked && <li className="rounded-btn-sm bg-ink/15 px-2.5 py-1">Celular vinculado</li>}
              {!patient.active && <li className="rounded-btn-sm bg-ink px-2.5 py-1 text-white">Dado de alta</li>}
            </ul>
          </div>
        </header>

        <div className="flex flex-col gap-gutter-xl px-gutter-lg py-gutter-lg sm:px-gutter-xl">
          <div className="flex flex-wrap items-end justify-between gap-gutter-md">
            <PatientActions patientId={patient.id} active={patient.active} ownerId={patient.owner_id} assignees={assignees} />
            {patient.active && summary?.linked && (
              <section aria-label="Vinculación del celular">
                <LinkDevice patientId={patient.id} />
              </section>
            )}
          </div>

          {patient.active && summary && !summary.linked && (
            <Card className="flex flex-col gap-gutter-sm border-2 border-dashed bg-surface-container-low">
              <h2 className="text-title-lg text-on-surface">Aún no vincula su celular</h2>
              <p className="text-body-md text-on-surface-variant">La adherencia y las sensaciones aparecerán cuando el paciente use la app.</p>
              <LinkDevice patientId={patient.id} />
            </Card>
          )}

          {summary && (
            <section aria-label="Adherencia y sensaciones" className="grid grid-cols-2 gap-gutter-lg lg:grid-cols-4">
              <MetricCard
                label="Adherencia real (14d)"
                value={summary.adherence.rate === null ? '—' : `${Math.round(summary.adherence.rate * 100)}%`}
                caption={
                  summary.adherence.scheduled === 0
                    ? 'Sin sesiones programadas'
                    : `${summary.adherence.done} de ${summary.adherence.scheduled} sesiones`
                }
                footer={<AdherenceBadge level={summary.adherence.level} />}
              />
              <MetricCard
                label="Racha de constancia"
                value={`${summary.streak.current} ${summary.streak.current === 1 ? 'día' : 'días'}`}
                caption={`Mejor marca: ${summary.streak.best}`}
              />
              <MetricCard
                label="Dolor promedio (EVA)"
                value={summary.painAvg14 === null ? '—' : summary.painAvg14.toFixed(1).replace('.', ',')}
                caption="Escala EVA, últimos 14 días"
              />
              <MetricCard
                label="Último registro"
                value={lastRecord ? formatDateTime(lastRecord.createdAt).split(' · ')[1]! : '—'}
                caption={lastRecord ? formatDateTime(lastRecord.createdAt).split(' · ')[0] : undefined}
              />
            </section>
          )}

          <div className="grid grid-cols-1 gap-gutter-xl lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
            {summary && (
              <div className="flex min-w-0 flex-col gap-gutter-lg">
                <section aria-label="Ejercicios hechos por día" className="flex flex-col gap-gutter-sm">
                  <h2 className="flex items-baseline justify-between text-title-lg text-on-surface">
                    Ejercicios hechos por día <span className="text-label-sm font-normal text-on-surface-variant">14 días</span>
                  </h2>
                  <DailyBars days={days} />
                </section>
                <section aria-label="Dolor por sesión" className="flex flex-col gap-gutter-sm">
                  <h2 className="flex items-baseline justify-between text-title-lg text-on-surface">
                    Dolor por sesión <span className="text-label-sm font-normal text-on-surface-variant">alerta en 7</span>
                  </h2>
                  {painPoints.length > 0 ? <PainChart points={painPoints} /> : <p className="text-body-md text-on-surface-variant">Aún no hay registros del paciente.</p>}
                </section>
              </div>
            )}

            <section id="pauta" aria-label="Pauta domiciliaria" className={`flex min-w-0 flex-col gap-gutter-md ${summary ? '' : 'lg:col-span-2'}`}>
              <div className="flex flex-wrap items-baseline justify-between gap-gutter-sm">
                <h2 className="text-title-lg text-on-surface">
                  {mode === 'current' ? 'Pauta domiciliaria activa' : mode === 'past' ? 'Pauta domiciliaria terminada' : 'Pauta domiciliaria'}
                </h2>
                {current && (
                  <span className="font-mono text-label-md font-normal text-on-surface-variant">
                    {formatShortDate(current.start_date)} – {formatShortDate(current.end_date, true)}
                    {mode === 'future' && <span className="ml-2 font-body text-label-md">(programada)</span>}
                  </span>
                )}
              </div>
              {current && mode !== 'past' && patient.active && (
                <PlanDates
                  planId={current.id}
                  start={current.start_date}
                  end={current.end_date}
                  started={mode === 'current'}
                  earliestEnd={earliestEnd({ start: current.start_date }, lastCompletionOf(current.id), today)}
                />
              )}
              {current ? (
                <PlanBuilder
                  planId={current.id}
                  items={items}
                  exercises={exercises}
                  todayStatus={isCurrent ? todayStatus : undefined}
                  rates={isCurrent ? rates : undefined}
                  mode={patient.active ? mode : 'past'}
                  previous={previous}
                  ended={ended}
                />
              ) : patient.active ? (
                <Card className="flex flex-col gap-gutter-md">
                  <p className="text-body-md text-on-surface-variant">Este paciente aún no tiene una pauta vigente.</p>
                  <NewPlanForm patientId={patient.id} defaultStart={nextStart} defaultEnd={addDaysISO(nextStart, 27)} />
                </Card>
              ) : (
                <p className="text-body-md text-on-surface-variant">Sin pauta vigente.</p>
              )}
            </section>
          </div>

          <TreatmentHistory patientId={patient.id} phases={phases} weeks={weeks} selectedId={current?.id ?? null} />
          {patient.active && !nextPlan && (copySource || protocolOptions.length > 0) && (
            <div className="flex flex-col gap-gutter-sm">
              <span className="text-label-md text-on-surface-variant">
                {todayPlan
                  ? '¿Pasa a otra etapa? Copia esta pauta o parte de un protocolo y ajusta la dosis.'
                  : plans.length === 0
                    ? 'También puedes partir de un protocolo del servicio y ajustar la dosis.'
                    : 'No tiene una pauta vigente. Programa la siguiente; las anteriores quedan en la historia.'}
              </span>
              <NextPhaseForm patientId={patient.id} current={copySource} protocols={protocolOptions} earliestStart={nextStartMin} />
            </div>
          )}

          {summary && (
            <>
              {weekDays.length > 0 && (
                <section aria-label="Cumplimiento semanal" className="flex flex-col gap-gutter-md">
                  <h2 className="text-title-lg text-on-surface">Cumplimiento semanal</h2>
                  <WeeklyCompliance days={weekDays} />
                </section>
              )}
              <section aria-label="Sensaciones recientes" className="flex flex-col gap-gutter-md">
                <h2 className="text-title-lg text-on-surface">Sensaciones recientes</h2>
                <RecentSensations rows={recent} />
              </section>
            </>
          )}

          {camera.length > 0 && (
            <section aria-label="Técnica medida con la cámara" className="flex flex-col gap-gutter-md">
              <h2 className="text-title-lg text-on-surface">Técnica medida con la cámara</h2>
              <CameraSummary exercises={camera} />
            </section>
          )}

          <section aria-label="Alerta de dolor" className="flex flex-col gap-gutter-sm">
            <h2 className="text-title-lg text-on-surface">Alerta de dolor</h2>
            <PainThreshold patientId={patient.id} value={patient.pain_alert_min ?? null} disabled={!patient.active || member?.role === 'jefatura'} />
          </section>

          {member?.role !== 'jefatura' && (
            <section aria-label="Registro de cambios" className="flex flex-col gap-gutter-md">
              <h2 className="text-title-lg text-on-surface">Registro de cambios</h2>
              <ChangeLog rows={changeLog} more={moreChanges} />
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
