import 'server-only';
import { ApiError, GoogleGenAI } from '@google/genai';
import { SUGGESTION_PROMPT, SUGGESTION_SCHEMA, videoSuggestion, type VideoSuggestion } from './videoSuggestion';

const MODEL = 'gemini-3.8-flash';
const POLL_MS = 2000;
const MAX_WAIT_MS = 120_000;

export const geminiEnabled = () => !!process.env.GEMINI_API_KEY;

/** Lo que se usa del SDK (así las pruebas no llaman a Google). */
export type GeminiClient = Pick<GoogleGenAI, 'files' | 'interactions'>;
const client = (): GeminiClient => new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY! });

/** El video no se pudo ver: privado, borrado, con restricción de edad o un formato que Gemini no lee. */
export class VideoUnavailable extends Error {}

async function ask(ai: GeminiClient, video: { uri: string; mime_type?: string }): Promise<VideoSuggestion> {
  const r = await ai.interactions.create({
    model: MODEL,
    input: [
      { type: 'video', ...video },
      { type: 'text', text: SUGGESTION_PROMPT },
    ],
    response_format: { type: 'text', mime_type: 'application/json', schema: SUGGESTION_SCHEMA },
    store: false, // por defecto Google guarda la conversación; aquí no se guarda nada
  });
  return videoSuggestion.parse(JSON.parse(r.output_text ?? ''));
}

export async function suggestFromYouTube(url: string, ai: GeminiClient = client()): Promise<VideoSuggestion> {
  try {
    return await ask(ai, { uri: url });
  } catch (e) {
    // Un 400, 403 o 404 con la clave buena es que Gemini no puede ver ese video.
    const status = e instanceof ApiError ? e.status : (e as { status?: unknown })?.status;
    if ((status === 400 || status === 403 || status === 404) && !/api.?key|billing|permission_denied/i.test(String((e as Error).message))) {
      console.error('Gemini no pudo ver el video:', status, String((e as Error).message).slice(0, 300));
      throw new VideoUnavailable();
    }
    throw e;
  }
}

/** Sube el video a Gemini, espera a que lo procese, pide la propuesta y borra el archivo, también si algo falla. */
export async function suggestFromFile(file: Blob, mimeType: string, ai: GeminiClient = client(), pollMs = POLL_MS): Promise<VideoSuggestion> {
  let f = await ai.files.upload({ file, config: { mimeType } });
  const name = f.name!;
  try {
    const limit = Date.now() + MAX_WAIT_MS;
    while (f.state !== 'ACTIVE') {
      if (f.state === 'FAILED') throw new VideoUnavailable();
      if (Date.now() > limit) throw new Error('Gemini tardó demasiado en procesar el video');
      await new Promise((r) => setTimeout(r, pollMs));
      f = await ai.files.get({ name });
    }
    return await ask(ai, { uri: f.uri!, mime_type: mimeType });
  } finally {
    await ai.files.delete({ name }).catch(() => console.error('No se pudo borrar un video de Gemini; Google lo borra solo a las 48 h.'));
  }
}
