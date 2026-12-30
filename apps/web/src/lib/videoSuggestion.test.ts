import { describe, expect, it, vi } from 'vitest';
// @ts-expect-error módulo del navegador, sin tipos
import { EXERCISES } from '../../public/tecnica/coach.js';
import { draftFrom, draftProblems, draftToInput } from './exerciseDraft';
import { suggestFromFile, suggestFromYouTube, VideoUnavailable, type GeminiClient } from './gemini';
import { isOwnTmpPath, tmpPathFor } from './storage';
import { applySuggestion, SUGGESTION_SCHEMA, videoSuggestion } from './videoSuggestion';

vi.mock('server-only', () => ({}));

const raw = {
  es_ejercicio: true, nombre: ' Sentadilla ', zona: 'Rodilla', tipo_dosis: 'reps', series: 3, repeticiones: 10, segundos: 0,
  frase_corta: 'Baja lento', pasos: ['Párate derecho', ' ', 'Baja'], precauciones: 'Para si duele.', movimiento: 'sentadilla', vista: 'lado',
};
const url = 'https://youtu.be/abc123XYZ_-';

describe('propuesta de Gemini', () => {
  it('se valida y se limpia antes de llenar el formulario', () => {
    const s = videoSuggestion.parse({ ...raw, frase_corta: 'x'.repeat(200), series: 900, movimiento: 'ninguno', pasos: Array(15).fill('y'.repeat(300)) });
    expect(s).toMatchObject({ nombre: 'Sentadilla', series: null, movimiento: null });
    expect([s.frase_corta.length, s.pasos.length, s.pasos[0]!.length]).toEqual([80, 10, 200]);
    expect(videoSuggestion.safeParse({ ...raw, zona: 'Pie' }).success).toBe(false);
    expect(videoSuggestion.safeParse({}).success).toBe(false);
  });
  it('el esquema que se pide y el que se valida tienen los mismos campos', () => {
    expect(Object.keys(SUGGESTION_SCHEMA.properties)).toEqual(Object.keys(videoSuggestion.shape));
    expect(SUGGESTION_SCHEMA.required).toEqual(Object.keys(videoSuggestion.shape));
  });
  it('link: valores de partida, todo marcado y Crear bloqueado hasta revisar', () => {
    const d = applySuggestion(draftFrom(), videoSuggestion.parse(raw), { url }, EXERCISES.sentadilla, null);
    expect(d).toMatchObject({ title: 'Sentadilla', media: 'video_link', url, move: 'sentadilla', figOn: true, camOn: true, rules: null, pasos: ['Párate derecho', 'Baja'] });
    expect(d.sug).toEqual(['title', 'zona', 'tipo', 'hint', 'pasos', 'desc', 'move']);
    expect(Object.keys(draftProblems(d))).toEqual(['reviewed']);
    expect(draftProblems({ ...d, reviewed: true })).toEqual({});
    expect(draftToInput(d).ai_assisted).toBe(true);
  });
  it('video propio medido: la cámara queda con lo medido y los avisos de la plantilla', () => {
    const d = applySuggestion(draftFrom(), videoSuggestion.parse(raw), { file: {} as File }, EXERCISES.sentadilla, { reposo: 172, meta: 92, tempo: { ida: 2, vuelta: 1, pausa: 0 }, reps: 4 });
    expect(d.sug).toEqual(expect.arrayContaining(['rango', 'tempo']));
    expect(draftToInput(d)).toMatchObject({ media_type: 'video_upload', camera_check: true, camera_rules: { reposo: 172, meta: 92, limites: EXERCISES.sentadilla.limites } });
  });
  it('isométrico o movimiento desconocido: sin figura ni cámara', () => {
    const s = videoSuggestion.parse({ ...raw, tipo_dosis: 'sostener', repeticiones: 0, segundos: 30 });
    const d = applySuggestion(draftFrom(), s, { url }, EXERCISES.sentadilla, null);
    expect(d).toMatchObject({ tipo: 'sostener', hold: '30', reps: '', figOn: false, camOn: false, move: '' });
  });
});

function fake(o: { states?: string[]; answer?: () => string } = {}) {
  const states = o.states ?? ['ACTIVE'], calls: string[] = [];
  const create = vi.fn(async (_req: object) => { calls.push('pide'); return { output_text: o.answer ? o.answer() : JSON.stringify(raw) }; });
  const next = async () => ({ name: 'files/1', uri: 'uri-1', state: states.length > 1 ? states.shift() : states[0] });
  const ai = {
    files: { upload: async () => { calls.push('sube'); return next(); }, get: async () => { calls.push('espera'); return next(); }, delete: async () => { calls.push('borra'); return {}; } },
    interactions: { create },
  } as unknown as GeminiClient;
  return { ai, calls, create };
}

describe('Gemini', () => {
  it('video propio: sube, espera, pide sin guardar en Google y borra', async () => {
    const f = fake({ states: ['PROCESSING', 'PROCESSING', 'ACTIVE'] });
    expect((await suggestFromFile(new Blob(), 'video/mp4', f.ai, 1)).nombre).toBe('Sentadilla');
    expect(f.calls).toEqual(['sube', 'espera', 'espera', 'pide', 'borra']);
    expect(f.create.mock.calls[0]![0]).toMatchObject({ store: false, input: [{ type: 'video', uri: 'uri-1', mime_type: 'video/mp4' }, { type: 'text' }] });
  });
  it('borra el archivo también si el proceso o la respuesta fallan', async () => {
    const a = fake({ states: ['FAILED'] });
    await expect(suggestFromFile(new Blob(), 'video/mp4', a.ai, 1)).rejects.toThrow(VideoUnavailable);
    expect(a.calls.at(-1)).toBe('borra');
    const b = fake({ answer: () => 'no es json' });
    await expect(suggestFromFile(new Blob(), 'video/mp4', b.ai, 1)).rejects.toThrow();
    expect(b.calls.at(-1)).toBe('borra');
  });
  it('YouTube: distingue un video que no se puede ver de una clave mala o una caída', async () => {
    const boom = (status: number, message: string) => fake({ answer: () => { throw Object.assign(new Error(message), { status }); } }).ai;
    await expect(suggestFromYouTube(url, boom(403, 'The caller cannot access the video'))).rejects.toThrow(VideoUnavailable);
    await expect(suggestFromYouTube(url, boom(400, 'API key not valid'))).rejects.not.toThrow(VideoUnavailable);
    await expect(suggestFromYouTube(url, boom(503, 'overloaded'))).rejects.not.toThrow(VideoUnavailable);
  });
});

it('carpeta temporal: solo la propia y solo video', () => {
  const me = '11111111-1111-4111-8111-111111111111', other = '22222222-2222-4222-8222-222222222222';
  expect(isOwnTmpPath(me, tmpPathFor(me, 'video/mp4'))).toBe(true);
  expect(isOwnTmpPath(other, tmpPathFor(me, 'video/webm'))).toBe(false);
  expect(isOwnTmpPath(me, `tmp/${me}/../${other}/a.mp4`)).toBe(false);
  expect(isOwnTmpPath(me, `exercises/${me}/${other}.mp4`)).toBe(false);
});
