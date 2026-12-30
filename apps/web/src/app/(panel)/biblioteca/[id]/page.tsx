import { CAMERA_KEYS, DOSE_LABELS, doseParts } from '@app/shared';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { MediaPreview } from '@/components/MediaPreview';
import { Badge, buttonClasses, Icon } from '@/components/ui';
import { getCurrentMember } from '@/lib/currentMember';
import type { ExerciseRow } from '@/lib/db';
import { MEDIA_BUCKET } from '@/lib/storage';
import { createClient } from '@/lib/supabase/server';
import { ExerciseForm } from '../ExerciseForm';
import { FigureSummary } from '../FigureSummary';
import { ToggleActive } from '../ToggleActive';

type Params = Promise<{ id: string }>;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function ExerciseDetailPage({ params, searchParams }: { params: Params; searchParams: Promise<{ editar?: string }> }) {
  const { id } = await params;
  const { editar } = await searchParams;
  if (!UUID.test(id)) notFound();

  const supabase = await createClient();
  const member = await getCurrentMember(supabase);
  const { data } = await supabase.from('exercises').select('*').eq('id', id).maybeSingle();
  if (!data) notFound();
  const e = data as ExerciseRow;

  // Solo comodidad de UI: RLS impone que edite el creador, coordinador o admin.
  const canEdit = !!member && (e.created_by === member.userId || member.role === 'coordinador' || member.role === 'admin');

  let signedUrl: string | null = null;
  if (e.storage_path) {
    const { data: s } = await supabase.storage.from(MEDIA_BUCKET).createSignedUrl(e.storage_path, 3600);
    signedUrl = s?.signedUrl ?? null;
  }

  const dose = doseParts({ sets: e.default_sets, reps: e.default_reps, duration_seconds: e.default_duration_seconds, hold_seconds: e.hold_seconds });
  const zone = [e.body_region, e.phase_label].filter(Boolean).join(' · ');
  const camera = CAMERA_KEYS.find((k) => k === e.camera_key);
  const editing = canEdit && !!editar;

  return (
    <div className={`flex flex-col ${editing ? '' : 'max-w-4xl'} gap-gutter-lg`}>
      <Link href="/biblioteca" className="inline-flex min-h-10 items-center gap-1 self-start text-label-md text-on-surface-variant hover:text-on-surface">
        <Icon name="arrow_back" size={16} />
        Biblioteca
      </Link>

      <header className="flex flex-wrap items-end justify-between gap-gutter-md">
        <div className="flex flex-col gap-gutter-sm">
          <div className="flex items-center gap-gutter-sm">
            {zone && <Badge>{zone}</Badge>}
            <Badge>{DOSE_LABELS[e.dose_type]}</Badge>
            {!e.active && <Badge tone="warning">Desactivado</Badge>}
          </div>
          <h1 className="font-headline text-headline-lg max-sm:text-[40px] text-on-surface">{e.title}</h1>
          <p className="flex items-baseline gap-gutter-md">
            <span className="font-display text-display-md tabular-nums text-on-surface">{dose.big}</span>
            {dose.small && <span className="text-body-lg text-on-surface-variant">{dose.small}</span>}
          </p>
        </div>
        {canEdit && !editing && (
          <div className="flex items-start gap-gutter-sm">
            <Link href={`/biblioteca/${e.id}?editar=1`} className={buttonClasses('secondary')}>
              <Icon name="edit" />
              Editar
            </Link>
            <ToggleActive id={e.id} active={e.active} />
          </div>
        )}
      </header>

      {editing ? (
        <ExerciseForm exercise={e} cancelHref={`/biblioteca/${e.id}`} savedFileUrl={signedUrl} />
      ) : (
        <>
          <MediaPreview mediaType={e.media_type} mediaUrl={e.media_url} signedUrl={signedUrl} title={e.title} region={e.body_region} />
          {e.execution_hint && (
            <p className="flex items-center gap-gutter-sm text-body-md text-on-surface-variant">
              <Icon name="info" size={18} />
              {e.execution_hint}
            </p>
          )}
          {e.instructions && e.instructions.length > 0 && (
            <section className="flex flex-col gap-gutter-sm">
              <h2 className="text-title-lg text-on-surface">Pasos de ejecución</h2>
              <ol className="flex flex-col gap-gutter-sm">
                {e.instructions.map((step, i) => (
                  <li key={i} className="flex gap-gutter-md text-body-md text-on-surface">
                    <span className="font-display text-[28px] leading-none text-on-surface">{i + 1}</span>
                    {step}
                  </li>
                ))}
              </ol>
            </section>
          )}
          {e.description && (
            <section className="flex flex-col gap-gutter-sm">
              <h2 className="text-title-lg text-on-surface">Precauciones</h2>
              <p className="text-body-md text-on-surface">{e.description}</p>
            </section>
          )}
          <section className="flex flex-col gap-gutter-sm">
            <h2 className="text-title-lg text-on-surface">Figura y cámara</h2>
            {camera ? (
              <FigureSummary move={camera} rules={e.camera_rules} camera={e.camera_check} />
            ) : (
              <p className="text-body-md text-on-surface-variant">{e.dose_type === 'reps' ? 'Sin figura ni cámara. Se activan en Editar.' : 'Sin figura ni cámara: solo se usan con repeticiones.'}</p>
            )}
          </section>
        </>
      )}
    </div>
  );
}
