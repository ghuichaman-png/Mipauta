import { videoThumbnail } from '@app/shared';
import { Figure } from './Figure';

/** Filtros SVG de duotono (tinta → señal y tinta → gris azulado). Se montan una vez en el layout raíz. */
export function DuotoneDefs() {
  const gray = '.33 .33 .33 0 0 .33 .33 .33 0 0 .33 .33 .33 0 0 0 0 0 1 0';
  return (
    <svg width="0" height="0" style={{ position: 'absolute' }} aria-hidden="true" focusable="false">
      <filter id="duo" colorInterpolationFilters="sRGB">
        <feColorMatrix type="matrix" values={gray} />
        <feComponentTransfer>
          <feFuncR type="table" tableValues=".075 1" />
          <feFuncG type="table" tableValues=".106 .36" />
          <feFuncB type="table" tableValues=".204 .12" />
        </feComponentTransfer>
      </filter>
      <filter id="duoInk" colorInterpolationFilters="sRGB">
        <feColorMatrix type="matrix" values={gray} />
        <feComponentTransfer>
          <feFuncR type="table" tableValues=".075 .70" />
          <feFuncG type="table" tableValues=".106 .74" />
          <feFuncB type="table" tableValues=".204 .83" />
        </feComponentTransfer>
      </filter>
    </svg>
  );
}

interface Source {
  mediaType?: 'video_upload' | 'video_link' | 'image' | null;
  mediaUrl?: string | null;
  /** URL firmada de Storage (imagen subida). */
  signedUrl?: string | null;
}

/** Imagen a mostrar: la subida, la miniatura oficial de YouTube o null (Drive, video subido o sin medio). */
export function thumbSource({ mediaType, mediaUrl, signedUrl }: Source): string | null {
  if (mediaType === 'image' && signedUrl) return signedUrl;
  if (mediaType === 'video_link' && mediaUrl) return videoThumbnail(mediaUrl);
  return null;
}

interface Props extends Source {
  /** Imagen explícita (vista previa de un archivo local); tiene prioridad sobre el medio. */
  src?: string | null;
  region?: string | null;
  /** 'signal' (tinta → señal, por defecto) o 'ink' (tinta → gris azulado, para "hecho"). */
  tone?: 'signal' | 'ink';
  /** Sin duotono: color real. */
  plain?: boolean;
  className?: string;
}

/**
 * Marco 4:3 con recorte centrado (object-fit: cover). Con imagen: duotono de la marca;
 * sin imagen: silueta de la región en el mismo marco.
 */
export function MediaThumb({ src, region, tone = 'signal', plain = false, className = '', ...source }: Props) {
  const url = src ?? thumbSource(source);
  return (
    <div className={`relative aspect-[4/3] w-full overflow-hidden bg-surface-container-low text-on-surface ${className}`}>
      {url ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={url}
          alt=""
          className="h-full w-full object-cover object-center"
          style={plain ? undefined : { filter: tone === 'ink' ? 'url(#duoInk)' : 'url(#duo)' }}
        />
      ) : (
        <div className="grid h-full w-full place-items-center p-[12%]">
          <Figure region={region} className="h-full w-full" />
        </div>
      )}
    </div>
  );
}
