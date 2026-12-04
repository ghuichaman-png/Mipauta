import { parseVideoLink } from '@app/shared';
import { Icon } from '@/components/ui';

interface Props {
  mediaType: 'video_upload' | 'video_link' | 'image';
  mediaUrl?: string | null;
  /** URL firmada de Storage (video subido o imagen). */
  signedUrl?: string | null;
  title: string;
}

function Placeholder({ icon, text }: { icon: string; text: string }) {
  return (
    <div className="flex aspect-video w-full flex-col items-center justify-center gap-gutter-xs rounded-md border border-outline-variant bg-surface-container-low text-on-surface-variant">
      <Icon name={icon} size={32} />
      <span className="text-label-md">{text}</span>
    </div>
  );
}

/** Muestra el medio del ejercicio. Los links se revalidan aquí: nunca se renderiza una URL sin pasar por parseVideoLink. */
export function MediaPreview({ mediaType, mediaUrl, signedUrl, title }: Props) {
  if (mediaType === 'video_link') {
    const link = mediaUrl ? parseVideoLink(mediaUrl) : null;
    if (!link) return <Placeholder icon="link_off" text="Link de video no soportado" />;
    return (
      <iframe
        src={link.embedUrl}
        title={title}
        sandbox="allow-scripts allow-same-origin allow-presentation"
        referrerPolicy="no-referrer"
        allowFullScreen
        className="aspect-video w-full rounded-md border border-outline-variant bg-surface-container-low"
      />
    );
  }
  if (!signedUrl) return <Placeholder icon={mediaType === 'image' ? 'image' : 'videocam'} text="Sin archivo cargado" />;
  if (mediaType === 'video_upload') {
    return <video src={signedUrl} controls preload="metadata" className="aspect-video w-full rounded-md border border-outline-variant bg-inverse-surface" />;
  }
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={signedUrl} alt={title} className="max-h-96 w-full rounded-md border border-outline-variant object-contain" />;
}
