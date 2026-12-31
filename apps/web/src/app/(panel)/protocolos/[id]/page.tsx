import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Icon } from '@/components/ui';
import { getCurrentMember } from '@/lib/currentMember';
import { createClient } from '@/lib/supabase/server';
import { PlanBuilder, type BuilderItem, type ExerciseOption } from '../../pacientes/PlanBuilder';
import { AddPhaseForm, PhaseHeader, ProtocolHeader } from '../ProtocolForms';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function ProtocoloPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const supabase = await createClient();
  const member = await getCurrentMember(supabase);
  const { data: protocol } = await supabase.from('protocols').select('id, name, description, active, created_by').eq('id', id).maybeSingle();
  if (!protocol) notFound();

  const [{ data: phaseRows }, { data: exRows }] = await Promise.all([
    supabase.from('protocol_phases').select('id, name, weeks, position').eq('protocol_id', id).order('position'),
    supabase.from('exercises').select('id, title, body_region, media_type, media_url, active, dose_type, default_sets, default_reps, default_duration_seconds, hold_seconds').order('title'),
  ]);
  const phases = (phaseRows ?? []) as { id: string; name: string; weeks: number; position: number }[];
  const phaseIds = phases.map((p) => p.id);
  const { data: itemRows } = phaseIds.length
    ? await supabase.from('protocol_items').select('*').in('phase_id', phaseIds).order('position')
    : { data: [] };
  const items = (itemRows ?? []) as (BuilderItem & { phase_id: string })[];
  const exercises = (exRows ?? []) as ExerciseOption[];

  const canEdit =
    !!member &&
    (member.role === 'coordinador' || member.role === 'admin' || (member.role === 'kinesiologo' && protocol.created_by === member.userId));
  const totalWeeks = phases.reduce((n, p) => n + p.weeks, 0);
  const order = phases.map((p) => p.id);

  return (
    <div className="mx-auto flex max-w-[1100px] flex-col gap-gutter-lg">
      <Link href="/protocolos" className="inline-flex min-h-10 items-center gap-1 self-start text-label-md text-on-surface-variant hover:text-on-surface">
        <Icon name="arrow_back" size={16} />
        Protocolos
      </Link>
      <header className="flex flex-col gap-gutter-sm">
        <h1 className="font-headline text-headline-lg max-sm:text-[40px] text-on-surface">{protocol.name as string}</h1>
        {protocol.description && <p className="max-w-[70ch] text-body-md text-on-surface-variant">{protocol.description as string}</p>}
        <p className="text-label-md font-normal text-on-surface-variant">
          {phases.length} {phases.length === 1 ? 'fase' : 'fases'} · {totalWeeks} {totalWeeks === 1 ? 'semana' : 'semanas'}
          {!protocol.active && ' · Archivado'}
        </p>
        {canEdit && (
          <ProtocolHeader id={id} name={protocol.name as string} description={(protocol.description as string | null) ?? null} active={protocol.active as boolean} />
        )}
      </header>

      {phases.map((ph, index) => (
        <section key={ph.id} aria-label={ph.name} className="flex flex-col gap-gutter-md rounded-lg border border-outline-variant bg-surface-container-lowest p-gutter-lg">
          <PhaseHeader protocolId={id} phase={ph} order={order} index={index} canEdit={canEdit} />
          <PlanBuilder
            kind="protocol"
            planId={ph.id}
            items={items.filter((i) => i.phase_id === ph.id)}
            exercises={exercises}
            mode={canEdit ? 'future' : 'past'}
            readOnlyNote={canEdit ? undefined : 'Lo edita quien creó el protocolo, o coordinación.'}
          />
        </section>
      ))}
      {phases.length === 0 && (
        <p className="rounded-lg border-2 border-dashed border-outline-variant p-gutter-lg text-center text-body-md text-on-surface-variant">
          El protocolo aún no tiene fases.
        </p>
      )}
      {canEdit && <AddPhaseForm protocolId={id} nextNumber={phases.length + 1} />}
    </div>
  );
}
