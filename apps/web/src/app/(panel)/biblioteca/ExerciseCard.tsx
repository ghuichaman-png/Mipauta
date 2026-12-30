import { doseParts } from '@app/shared';
import Link from 'next/link';
import { Badge, Icon, MediaThumb } from '@/components/ui';
import type { ExerciseRow } from '@/lib/db';

export function ExerciseCard({ exercise: e, thumbUrl }: { exercise: ExerciseRow; thumbUrl?: string | null }) {
  const zone = [e.body_region, e.phase_label].filter(Boolean).join(' · ');
  const dose = doseParts({ sets: e.default_sets, reps: e.default_reps, duration_seconds: e.default_duration_seconds, hold_seconds: e.hold_seconds });
  return (
    <Link
      href={`/biblioteca/${e.id}`}
      className="flex h-full flex-col overflow-hidden rounded-lg border border-outline-variant bg-surface-container-lowest transition-colors duration-[120ms] hover:border-on-surface"
    >
      <MediaThumb mediaType={e.media_type} mediaUrl={e.media_url} signedUrl={thumbUrl} region={e.body_region} />
      <div className="flex flex-1 flex-col justify-between gap-gutter-md p-gutter-md">
        <div className="flex flex-col gap-gutter-sm">
          <div className="flex items-center justify-between gap-gutter-sm">
            {zone && <Badge tone="neutral">{zone}</Badge>}
            <span className="flex flex-col items-end gap-1 text-right">
              <span className="font-display text-[34px] leading-none tabular-nums text-on-surface">{dose.big}</span>
              {dose.small && <span className="text-label-sm font-normal text-on-surface-variant">{dose.small}</span>}
            </span>
          </div>
          <h2 className="text-title-md text-on-surface">{e.title}</h2>
          {e.camera_key && (
            <p className="flex items-center gap-1 text-label-sm text-on-surface">
              <Icon name={e.camera_check ? 'photo_camera' : 'accessibility_new'} size={16} />
              {e.camera_check ? 'Con figura y cámara' : 'Con figura'}
            </p>
          )}
          {e.description && <p className="line-clamp-2 text-body-md text-on-surface-variant">{e.description}</p>}
        </div>
        {e.execution_hint && (
          <footer className="border-t border-outline-variant pt-gutter-sm text-label-sm font-normal text-on-surface-variant">{e.execution_hint}</footer>
        )}
      </div>
    </Link>
  );
}
