import { itemsForDate, patientSummary, treatmentWeek, weekStatus } from '@app/shared';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Badge, Card, Icon } from '@/components/ui';
import { getCurrentMember } from '@/lib/currentMember';
import { AdherenceBadge } from '@/components/clinical/AdherenceBadge';
import { MetricCard } from '@/components/clinical/MetricCard';
import { RecentSensations } from '@/components/clinical/RecentSensations';
import { WeeklyCompliance, type DayState } from '@/components/clinical/WeeklyCompliance';
import { listStatus, loadClinicalData } from '@/lib/clinicalData';
import { addDaysISO, formatShortDate, mondayOf, todayISO } from '@/lib/dates';
import type { PatientRow, PlanItemRow, PlanRow } from '@/lib/db';
import { createClient } from '@/lib/supabase/server';
import { LinkDevice } from '../LinkDevice';
import { NewPlanForm } from '../NewPlanForm';
import { PatientActions } from '../PatientActions';
import { PatientList } from '../PatientList';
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
  const { q = '', altas } = await searchParams;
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
      supabase.from('exercises').select('id, title, body_region, active, default_sets, default_reps, hold_seconds').order('title'),
    ]);
    items = (itemRows ?? []) as PlanItemRow[];
    exercises = (exRows ?? []) as ExerciseOption[];
  }

  // Métricas clínicas: una consulta por tabla para todos los pacientes visibles (lista + ficha).
  const now = new Date();
  const { inputs, reviewed } = await loadClinicalData(supabase, patients, today);
  const statuses = new Map(inputs.map((i) => [i.patientId, listStatus(i, reviewed, today, now)]));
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

  // Semana de tratamiento: desde el inicio de la primera pauta (o la creación del paciente si no hay).
  const treatmentStart = plans.length ? plans[plans.length - 1]!.start_date : patient.created_at.slice(0, 10);
  const week = treatmentWeek(treatmentStart, today);

  return (
    <div className="grid max-w-6xl grid-cols-1 items-start gap-gutter-xl lg:grid-cols-[240px_1fr] xl:grid-cols-[minmax(280px,340px)_1fr]">
      <PatientList patients={patients} selectedId={id} q={q} showDischarged={!!altas} ownerNames={ownerNames} statuses={statuses} />

      <div className="flex min-w-0 flex-col gap-gutter-lg">
        <header className="flex flex-wrap items-start justify-between gap-gutter-md border-b border-outline-variant pb-gutter-md">
          <div className="flex items-center gap-gutter-md">
            <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-surface-container text-on-surface-variant">
              <Icon name="person" size={28} />
            </span>
            <div className="flex flex-col gap-gutter-xs">
              <div className="flex flex-wrap items-center gap-gutter-sm">
                <h1 className="font-mono text-mono-lg text-on-surface">{patient.code}</h1>
                {week && <Badge>Semana <span className="ml-1 font-mono">{week}</span></Badge>}
                {!patient.active && <Badge tone="warning">Dado de alta</Badge>}
              </div>
              <p className="text-body-md text-on-surface-variant">
                {patient.condition_label}
                {ownerNames?.get(patient.owner_id) && <> · Tratante: {ownerNames.get(patient.owner_id)}</>}
              </p>
            </div>
          </div>
          <PatientActions patientId={patient.id} active={patient.active} ownerId={patient.owner_id} assignees={assignees} />
        </header>

        {patient.active && summary?.linked && (
          <section aria-label="Vinculación del celular" className="flex flex-col gap-gutter-sm">
            <LinkDevice patientId={patient.id} />
          </section>
        )}

        <section id="pauta" aria-label="Pauta domiciliaria" className="flex flex-col gap-gutter-md">
          <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
            <h2 className="font-headline text-title-lg text-on-surface">{isCurrent ? 'Pauta domiciliaria activa' : 'Pauta domiciliaria'}</h2>
            {current && (
              <span className="font-mono text-mono-md text-on-surface-variant">
                {formatShortDate(current.start_date)} – {formatShortDate(current.end_date, true)}
                {!isCurrent && <span className="ml-2 font-body text-label-md">(programada)</span>}
              </span>
            )}
          </div>
          {current ? (
            <PlanBuilder planId={current.id} items={items} exercises={exercises} todayStatus={isCurrent ? todayStatus : undefined} />
          ) : patient.active ? (
            <Card className="flex flex-col gap-gutter-md">
              <p className="text-body-md text-on-surface-variant">Este paciente aún no tiene una pauta vigente.</p>
              <NewPlanForm patientId={patient.id} defaultStart={today} defaultEnd={addDaysISO(today, 27)} />
            </Card>
          ) : (
            <p className="text-body-md text-on-surface-variant">Sin pauta vigente.</p>
          )}
        </section>

        {patient.active && summary && !summary.linked && (
          <Card className="flex flex-col gap-gutter-sm bg-surface-container-low">
            <h2 className="font-headline text-title-lg text-on-surface">Aún no vincula su celular</h2>
            <p className="text-body-md text-on-surface-variant">La adherencia y las sensaciones aparecerán cuando el paciente use la app.</p>
            <LinkDevice patientId={patient.id} />
          </Card>
        )}

        {summary && (
          <section aria-label="Adherencia y sensaciones" className="flex flex-col gap-gutter-lg">
            <div className="grid grid-cols-1 gap-gutter-md sm:grid-cols-3">
              <MetricCard
                label="Adherencia real (14d)"
                icon="monitoring"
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
                icon="local_fire_department"
                value={`${summary.streak.current} ${summary.streak.current === 1 ? 'día' : 'días'}`}
                caption={`Mejor marca: ${summary.streak.best}`}
              />
              <MetricCard
                label="Dolor promedio (EVA)"
                icon="healing"
                value={summary.painAvg14 === null ? '—' : summary.painAvg14.toFixed(1)}
                caption="Escala EVA, últimos 14 días"
              />
            </div>

            {weekDays.length > 0 && (
              <div className="flex flex-col gap-gutter-md">
                <h2 className="font-headline text-title-lg text-on-surface">Cumplimiento semanal</h2>
                <WeeklyCompliance days={weekDays} />
              </div>
            )}

            <div className="flex flex-col gap-gutter-md">
              <h2 className="font-headline text-title-lg text-on-surface">Sensaciones recientes</h2>
              <RecentSensations rows={recent} />
            </div>
          </section>
        )}

        <Link href="/pacientes" className="text-label-md text-on-surface-variant hover:text-on-surface lg:hidden">
          Volver a la lista
        </Link>
      </div>
    </div>
  );
}
