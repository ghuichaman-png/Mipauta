import { treatmentWeek } from '@app/shared';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Badge, Card, Icon } from '@/components/ui';
import { getCurrentMember } from '@/lib/currentMember';
import { addDaysISO, formatShortDate, todayISO } from '@/lib/dates';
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

  // Semana de tratamiento: desde el inicio de la primera pauta (o la creación del paciente si no hay).
  const treatmentStart = plans.length ? plans[plans.length - 1]!.start_date : patient.created_at.slice(0, 10);
  const week = treatmentWeek(treatmentStart, today);

  return (
    <div className="grid max-w-6xl grid-cols-1 items-start gap-gutter-xl lg:grid-cols-[240px_1fr] xl:grid-cols-[minmax(280px,340px)_1fr]">
      <PatientList patients={patients} selectedId={id} q={q} showDischarged={!!altas} ownerNames={ownerNames} />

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

        {patient.active && (
          <section aria-label="Vinculación del celular" className="flex flex-col gap-gutter-sm">
            <LinkDevice patientId={patient.id} />
          </section>
        )}

        <section aria-label="Pauta domiciliaria" className="flex flex-col gap-gutter-md">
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
            <PlanBuilder planId={current.id} items={items} exercises={exercises} />
          ) : patient.active ? (
            <Card className="flex flex-col gap-gutter-md">
              <p className="text-body-md text-on-surface-variant">Este paciente aún no tiene una pauta vigente.</p>
              <NewPlanForm patientId={patient.id} defaultStart={today} defaultEnd={addDaysISO(today, 27)} />
            </Card>
          ) : (
            <p className="text-body-md text-on-surface-variant">Sin pauta vigente.</p>
          )}
        </section>

        <Card className="flex items-start gap-gutter-md bg-surface-container-low">
          <Icon name="monitoring" size={24} className="text-on-surface-variant" />
          <div className="flex flex-col gap-gutter-xs">
            <h2 className="font-headline text-title-lg text-on-surface">Adherencia real y sensaciones</h2>
            <p className="text-body-md text-on-surface-variant">Disponible cuando el paciente use la app.</p>
          </div>
        </Card>

        <Link href="/pacientes" className="text-label-md text-on-surface-variant hover:text-on-surface lg:hidden">
          Volver a la lista
        </Link>
      </div>
    </div>
  );
}
