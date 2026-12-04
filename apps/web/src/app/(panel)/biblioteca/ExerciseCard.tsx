import { formatDose } from '@app/shared';
import Link from 'next/link';
import { Badge, Icon } from '@/components/ui';
import type { ExerciseRow } from '@/lib/db';

export function ExerciseCard({ exercise: e, thumbUrl }: { exercise: ExerciseRow; thumbUrl?: string | null }) {
  const zone = [e.body_region, e.phase_label].filter(Boolean).join(' · ');
  const dose = formatDose({ sets: e.default_sets, reps: e.default_reps, hold_seconds: e.hold_seconds });
  return (
    <Link
      href={`/biblioteca/${e.id}`}
      className="flex h-full flex-col justify-between gap-gutter-md rounded-md border border-outline-variant bg-surface-container-lowest p-gutter-md transition-colors duration-[120ms] hover:border-primary"
    >
      <div className="flex flex-col gap-gutter-sm">
        {thumbUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={thumbUrl} alt="" className="h-36 w-full rounded-sm border border-outline-variant object-cover" />
        ) : (
          <div className="flex h-36 w-full items-center justify-center rounded-sm border border-outline-variant bg-surface-container-low text-primary">
            <Icon name={e.media_type === 'image' ? 'image' : 'play_circle'} size={32} />
          </div>
        )}
        <div className="flex items-center justify-between gap-gutter-sm">
          {zone && <Badge>{zone}</Badge>}
          <span className="font-mono text-label-md text-on-surface-variant">{dose}</span>
        </div>
        <h2 className="font-body text-title-md text-on-surface">{e.title}</h2>
        {e.description && <p className="line-clamp-2 text-body-md text-on-surface-variant">{e.description}</p>}
      </div>
      {e.execution_hint && (
        <footer className="border-t border-outline-variant pt-gutter-sm text-label-sm text-on-surface-variant">{e.execution_hint}</footer>
      )}
    </Link>
  );
}
