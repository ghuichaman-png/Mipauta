import { itemsForDate, patientSummary, treatmentWeek, weekStatus } from '@app/shared';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { PatientHeading } from '@/components/names/PatientHeading';
import { Badge, Card } from '@/components/ui';
import { getCurrentMember } from '@/lib/currentMember';
import { AdherenceBadge } from '@/components/clinical/AdherenceBadge';
import { DailyBars } from '@/components/clinical/DailyBars';
import { MetricCard } from '@/components/clinical/MetricCard';
import { PainChart } from '@/components/clinical/PainChart';
import { RecentSensations } from '@/components/clinical/RecentSensations';
import { WeeklyCompliance, type DayState } from '@/components/clinical/WeeklyCompliance';
import { dayProgress, itemRates, loadClinicalData } from '@/lib/clinicalData';
import { addDaysISO, formatDateTime, formatShortDate, mondayOf, todayISO } from '@/lib/dates';
import type { PatientRow, PlanItemRow, PlanRow } from '@/lib/db';
import { createClient } from '@/lib/supabase/server';
import { LinkDevice } from '../LinkDevice';
import { NewPlanForm } from '../NewPlanForm';
import { PatientActions } from '../PatientActions';
import { PlanBuilder, type ExerciseOption } from '../PlanBuilder';
import { loadOwnerNames } from '../loaders';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function PacienteFichaPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ q?: string; altas?: string }>;
}) {
  const { id } = await params;
  await searchParams;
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
  // Pauta vigente (incluye hoy); si no hay, la próxima programada.
  const current =
    plans.find((p) => p.start_date <= today && today <= p.end_date) ??
    [...plans].reverse().find((p) => p.start_date > today) ??
    null;
  const isCurrent = !!current && current.start_date <= today;

  let items: PlanItemRow[] = [];
  let exercises: ExerciseOption[] = [];
  if (current) {
    const [{ data: itemRows }, { data: exRows }] = await Promise.all([
      supabase.from('plan_items').select('*').eq('plan_id', current.id).order('position'),
      supabase.from('exercises').select('id, title, body_region, media_type, media_url, active, dose_type, default_sets, default_reps, default_duration_seconds, hold_seconds').order('title'),
    ]);
    items = (itemRows ?? []) as PlanItemRow[];
    exercises = (exRows ?? []) as ExerciseOption[];
  }

  // Métricas clínicas: una consulta por tabla para todos los pacientes visibles (lista + ficha).
  const { inputs } = await loadClinicalData(supabase, patients, today);
  const clinical = inputs.find((i) => i.patientId === id) ?? null;
  const summary = clinical ? patientSummary(clinical, today) : null;
  const exerciseTitle = new Map(exercises.map((e) => [e.id, e.title]));
  const itemTitle = new Map(items.map((i) => [i.id, exerciseTitle.get(i.exercise_id) ?? 'Ejercicio']));
  const doneToday = new Set(
    (clinical?.completions ?? []).filter((c) => c.date === today && c.status === 'hecho').map((c) => c.planItemId),
  );
  const todayStatus: Record<string, 'hecho' | 'pendiente'> = {};
  if (clinical?.plan) {
    for (const i of itemsForDate(clinical.plan.items, today)) todayStatus[i.id] = doneToday.has(i.id) ? 'hecho' : 'pendiente';
  }
  const weekDays: { date: string; state: DayState }[] =
    clinical?.plan && current
      ? weekStatus(clinical.plan.items, clinical.completions, mondayOf(today), today).map((d) => {
          if (d.date < current.start_date || d.date > current.end_date) return { date: d.date, state: 'descanso' as const };
          if (d.state === 'pendiente') return { date: d.date, state: d.date === today ? ('hoy' as const) : ('programado' as const) };
          if (d.state === 'hecho' || d.state === 'parcial' || d.state === 'omitido' || d.state === 'descanso') return { date: d.date, state: d.state };
          return { date: d.date, state: 'programado' as const };
        })
      : [];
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

  // Semana de tratamiento: desde el inicio de la primera pauta (o la creación del paciente si no hay).
  const treatmentStart = plans.length ? plans[plans.length - 1]!.start_date : patient.created_at.slice(0, 10);
  const week = treatmentWeek(treatmentStart, today);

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
                <h2 className="text-title-lg text-on-surface">{isCurrent ? 'Pauta domiciliaria activa' : 'Pauta domiciliaria'}</h2>
                {current && (
                  <span className="font-mono text-label-md font-normal text-on-surface-variant">
                    {formatShortDate(current.start_date)} – {formatShortDate(current.end_date, true)}
                    {!isCurrent && <span className="ml-2 font-body text-label-md">(programada)</span>}
                  </span>
                )}
              </div>
              {current ? (
                <PlanBuilder planId={current.id} items={items} exercises={exercises} todayStatus={isCurrent ? todayStatus : undefined} rates={isCurrent ? rates : undefined} />
              ) : patient.active ? (
                <Card className="flex flex-col gap-gutter-md">
                  <p className="text-body-md text-on-surface-variant">Este paciente aún no tiene una pauta vigente.</p>
                  <NewPlanForm patientId={patient.id} defaultStart={today} defaultEnd={addDaysISO(today, 27)} />
                </Card>
              ) : (
                <p className="text-body-md text-on-surface-variant">Sin pauta vigente.</p>
              )}
            </section>
          </div>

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
        </div>
      </div>
    </div>
  );
}
