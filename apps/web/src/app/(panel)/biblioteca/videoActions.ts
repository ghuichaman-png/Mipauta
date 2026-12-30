'use server';

import { parseVideoLink } from '@app/shared';
import { todayISO } from '@/lib/dates';
import { geminiEnabled, suggestFromFile, suggestFromYouTube, VideoUnavailable } from '@/lib/gemini';
import { isOwnTmpPath, MAX_MEDIA_BYTES, MEDIA_BUCKET } from '@/lib/storage';
import { createClient } from '@/lib/supabase/server';
import type { VideoSuggestion } from '@/lib/videoSuggestion';

const DAILY_LIMIT = 20;

export type AnalyzeResult = { ok: true; suggestion: VideoSuggestion } | { ok: false; error: string };
const fail = (error: string): AnalyzeResult => ({ ok: false, error });

/** Analiza un link de YouTube o un video que el navegador dejó en la carpeta temporal del usuario. */
export async function analyzeVideo(source: { url: string } | { path: string }): Promise<AnalyzeResult> {
  if (!geminiEnabled()) return fail('El análisis de videos no está configurado.');
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return fail('Tu sesión expiró. Vuelve a ingresar.');

  const path = 'path' in source ? String(source.path) : null;
  if (path !== null && !isOwnTmpPath(user.id, path)) return fail('Archivo inválido.');
  const bucket = supabase.storage.from(MEDIA_BUCKET);

  try {
    let url = '';
    if ('url' in source) {
      const link = parseVideoLink(String(source.url));
      if (link?.provider !== 'youtube') return fail('Pega un link de YouTube.');
      url = `https://www.youtube.com/watch?v=${link.embedUrl.split('/').pop()}`;
    }

    // Si el análisis número 20 hacia atrás es de hoy, ya usó los del día.
    const { data: used, error: usedError } = await supabase.from('ai_usage').select('at').eq('kind', 'video').order('at', { ascending: false }).limit(DAILY_LIMIT);
    if (usedError) return fail('No se pudo analizar el video. Inténtalo de nuevo.');
    const oldest = used[DAILY_LIMIT - 1]?.at as string | undefined;
    if (oldest && todayISO(new Date(oldest)) === todayISO()) return fail('Llegaste al límite de hoy.');
    // Se anota antes de llamar: un intento que falla también cuenta. RLS rechaza a quien no puede crear ejercicios.
    const { error: denied } = await supabase.from('ai_usage').insert({ user_id: user.id, kind: 'video' });
    if (denied) return fail('No tienes permiso para esta acción.');

    let suggestion: VideoSuggestion;
    if (path === null) {
      suggestion = await suggestFromYouTube(url);
    } else {
      const { data: blob } = await bucket.download(path);
      if (!blob) return fail('No se pudo leer el video. Inténtalo de nuevo.');
      if (blob.size > MAX_MEDIA_BYTES) return fail('El archivo supera los 50 MB.');
      suggestion = await suggestFromFile(blob, path.endsWith('.webm') ? 'video/webm' : 'video/mp4');
    }
    return suggestion.es_ejercicio ? { ok: true, suggestion } : fail('No parece un ejercicio.');
  } catch (e) {
    if (e instanceof VideoUnavailable) return fail(path === null ? 'Solo funciona con videos públicos de YouTube.' : 'No se pudo leer el video. Prueba con otro archivo MP4 o WebM.');
    console.error('Análisis de video:', e instanceof Error ? `${e.name}: ${e.message.slice(0, 300)}` : 'error desconocido');
    return fail('El análisis no está disponible en este momento. Inténtalo más tarde.');
  } finally {
    if (path !== null) await bucket.remove([path]);
  }
}
