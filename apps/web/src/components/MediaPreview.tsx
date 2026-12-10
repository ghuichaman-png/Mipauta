import { parseVideoLink } from '@app/shared';
import { Figure, Icon } from '@/components/ui';

interface Props {
  mediaType: 'video_upload' | 'video_link' | 'image';
  mediaUrl?: string | null;
  /** URL firmada de Storage (video subido o imagen). */
  signedUrl?: string | null;
  title: string;
  /** Región corporal: sin medio, se muestra su silueta. */
  region?: string | null;
}

function Placeholder({ icon, text, region }: { icon: string; text: string; region?: string | null }) {
  return (
    <div className="flex aspect-video w-full flex-col items-center justify-center gap-gutter-xs rounded-lg border border-outline-variant bg-surface-container-low text-on-surface-variant">
      {region ? <Figure region={region} className="h-3/5 text-on-surface" /> : <Icon name={icon} size={32} />}
      <span className="text-label-md">{text}</span>
    </div>
  );
}

/** Muestra el medio del ejercicio. Los links se revalidan aquí: nunca se renderiza una URL sin pasar por parseVideoLink. */
export function MediaPreview({ mediaType, mediaUrl, signedUrl, title, region }: Props) {
  if (mediaType === 'video_link') {
    const link = mediaUrl ? parseVideoLink(mediaUrl) : null;
    if (!link) return <Placeholder icon="link_off" text="Link de video no soportado" region={region} />;
    return (
      <iframe
        src={link.embedUrl}
        title={title}
        sandbox="allow-scripts allow-same-origin allow-presentation"
        referrerPolicy="no-referrer"
        allowFullScreen
        className="aspect-video w-full rounded-lg border border-outline-variant bg-surface-container-low"
      />
    );
  }
  if (!signedUrl) return <Placeholder icon={mediaType === 'image' ? 'image' : 'videocam'} text="Sin archivo cargado" region={region} />;
  if (mediaType === 'video_upload') {
    return <video src={signedUrl} controls preload="metadata" className="aspect-video w-full rounded-lg border border-outline-variant bg-inverse-surface" />;
  }
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={signedUrl} alt={title} className="max-h-96 w-full rounded-lg border border-outline-variant object-contain" />;
}
