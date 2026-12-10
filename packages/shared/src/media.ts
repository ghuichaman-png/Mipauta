export type VideoLink = { provider: 'youtube' | 'drive'; embedUrl: string };

const YT_HOSTS = new Set(['youtube.com', 'www.youtube.com', 'm.youtube.com']);
const YT_ID = /^[A-Za-z0-9_-]{6,32}$/;
const DRIVE_ID = /^[A-Za-z0-9_-]{10,128}$/;

function youtube(id: string | null | undefined): VideoLink | null {
  if (!id || !YT_ID.test(id)) return null;
  return { provider: 'youtube', embedUrl: `https://www.youtube-nocookie.com/embed/${id}` };
}

/**
 * Valida un link de video y devuelve la URL a incrustar, o null si no es soportado.
 * Solo https y hosts exactos de YouTube / Drive; el embed se reconstruye desde el id
 * (nunca se reutiliza la URL ingresada).
 */
export function parseVideoLink(input: string): VideoLink | null {
  let u: URL;
  try {
    u = new URL(input.trim());
  } catch {
    return null;
  }
  if (u.protocol !== 'https:' || u.username || u.password || u.port) return null;
  const parts = u.pathname.split('/').filter(Boolean);

  if (u.hostname === 'youtu.be') return parts.length === 1 ? youtube(parts[0]) : null;

  if (YT_HOSTS.has(u.hostname)) {
    if (parts[0] === 'watch' && parts.length === 1) return youtube(u.searchParams.get('v'));
    if ((parts[0] === 'shorts' || parts[0] === 'embed') && parts.length === 2) return youtube(parts[1]);
    return null;
  }

  if (u.hostname === 'drive.google.com') {
    if (parts[0] === 'file' && parts[1] === 'd' && parts[2] && DRIVE_ID.test(parts[2])) {
      return { provider: 'drive', embedUrl: `https://drive.google.com/file/d/${parts[2]}/preview` };
    }
    return null;
  }
  return null;
}

/** Miniatura oficial de un video de YouTube (Drive no ofrece una pública): null si no hay. */
export function videoThumbnail(input: string): string | null {
  const link = parseVideoLink(input);
  if (!link || link.provider !== 'youtube') return null;
  const id = link.embedUrl.split('/').pop();
  return `https://i.ytimg.com/vi/${id}/hqdefault.jpg`;
}
