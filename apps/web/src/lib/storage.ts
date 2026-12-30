export const MEDIA_BUCKET = 'exercise-media';
export const MAX_MEDIA_BYTES = 50 * 1024 * 1024;
export const ACCEPTED_VIDEO = ['video/mp4', 'video/webm'] as const;
export const ACCEPTED_IMAGE = ['image/jpeg', 'image/png', 'image/webp'] as const;

const EXT_BY_MIME: Record<string, string> = {
  'video/mp4': 'mp4',
  'video/webm': 'webm',
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type StoragePath = { ok: true; path: string } | { ok: false; error: string };

/** Valida tipo y tamaño del archivo (el nombre original no se usa: la extensión sale del tipo). */
export function validateMediaFile(mime: string, size: number): string | null {
  if (!EXT_BY_MIME[mime]) return 'Formato no permitido. Usa MP4, WebM, JPG, PNG o WebP.';
  if (size <= 0) return 'El archivo está vacío.';
  if (size > MAX_MEDIA_BYTES) return 'El archivo supera los 50 MB.';
  return null;
}

/** Ruta en Storage: exercises/{exercise_id}/{uuid}.{ext}. */
export function storagePathFor(exerciseId: string, _fileName: string, mime: string, size: number): StoragePath {
  if (!UUID.test(exerciseId)) return { ok: false, error: 'Ejercicio inválido.' };
  const error = validateMediaFile(mime, size);
  if (error) return { ok: false, error };
  return { ok: true, path: `exercises/${exerciseId}/${crypto.randomUUID()}.${EXT_BY_MIME[mime]}` };
}

/** Carpeta temporal del usuario: el video pasa por aquí camino al análisis y se borra al terminar. */
export const tmpPathFor = (userId: string, mime: string) => `tmp/${userId}/${crypto.randomUUID()}.${EXT_BY_MIME[mime]}`;
export function isOwnTmpPath(userId: string, path: string): boolean {
  const m = /^tmp\/([0-9a-f-]{36})\/([0-9a-f-]{36})\.(mp4|webm)$/i.exec(path);
  return !!m && m[1] === userId && UUID.test(m[2]!);
}

/** ¿Esta ruta pertenece a este ejercicio y tiene una extensión permitida para el tipo de medio? */
export function isOwnMediaPath(exerciseId: string, path: string, mediaType: 'video_upload' | 'image'): boolean {
  const m = /^exercises\/([0-9a-f-]{36})\/[0-9a-f-]{36}\.(mp4|webm|jpg|png|webp)$/i.exec(path);
  if (!m || m[1]!.toLowerCase() !== exerciseId.toLowerCase()) return false;
  const video = m[2] === 'mp4' || m[2] === 'webm';
  return mediaType === 'video_upload' ? video : !video;
}
