'use client';

import { parseVideoLink } from '@app/shared';
import { useState } from 'react';
import { Button, buttonClasses, Card, Input } from '@/components/ui';
import { isFrontal, loadCoach, type Coach, type CoachExercise } from '@/lib/coach';
import { ACCEPTED_VIDEO, MEDIA_BUCKET, tmpPathFor, validateMediaFile } from '@/lib/storage';
import { createClient } from '@/lib/supabase/client';
import { trackVideo } from '@/lib/videoMeasure';
import type { Measured, VideoSource, VideoSuggestion } from '@/lib/videoSuggestion';
import { ErrorText, Hint, Sug } from './formParts';
import { analyzeVideo } from './videoActions';

const NOT_MEASURED = 'No pude medir el video; quedan los valores de partida.';
const MIN_SEEN = 0.7; // parte del video en que se debe ver bien la articulación
const GENERIC = 'No se pudo analizar el video. Revisa tu conexión e inténtalo de nuevo.';

export interface VideoResult {
  suggestion: VideoSuggestion;
  source: VideoSource;
  tpl: CoachExercise | null;
  measured: Measured | null;
}

const secs = (n: number) => `${n.toLocaleString('es-CL')} s`;

function describe(coach: Coach | null, { suggestion: s, source, tpl, measured }: VideoResult): string {
  if (s.tipo_dosis !== 'reps' || !tpl) return 'No es uno de los movimientos que sabe hacer la figura, así que la figura y la cámara quedan apagadas.';
  if ('url' in source) return `Reconocí: ${tpl.nombre}. Desde YouTube no se miden ángulos: la cámara queda con los valores de partida; ajústalos con la figura.`;
  if (!measured) return `Reconocí: ${tpl.nombre}. ${NOT_MEASURED}`;
  const down = tpl.ida === 'excentrica', { ida, vuelta, pausa } = measured.tempo;
  const joint = coach?.MEASURE_LABEL[tpl.principal].toLowerCase() ?? 'ángulo';
  return `Medí ${measured.reps} repeticiones de ${tpl.nombre}: ${joint} de ${measured.reposo}° a ${measured.meta}°, unos ${secs(ida)} al ${down ? 'bajar' : 'subir'}${pausa ? `, ${secs(pausa)} de pausa` : ''} y ${secs(vuelta)} al ${down ? 'subir' : 'bajar'}.`;
}

export function VideoStart({ onResult }: { onResult: (r: VideoResult) => void }) {
  const [url, setUrl] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [running, setRunning] = useState<'url' | 'file' | null>(null);
  const [pct, setPct] = useState(0);
  const [done, setDone] = useState<string | null>(null);

  async function run(kind: 'url' | 'file', work: () => Promise<VideoResult | string>) {
    setError(null);
    setPct(0);
    setRunning(kind);
    try {
      const r = await work();
      if (typeof r === 'string') return setError(r);
      setDone(describe(await loadCoach().catch(() => null), r));
      onResult(r);
    } catch {
      setError(GENERIC);
    } finally {
      setRunning(null);
    }
  }

  function fromLink() {
    const link = parseVideoLink(url);
    if (link?.provider !== 'youtube') return setError('Pega un link de YouTube (youtu.be/… o youtube.com/watch?v=…).');
    void run('url', async () => {
      const r = await analyzeVideo({ url: url.trim() });
      if (!r.ok) return r.error;
      const move = r.suggestion.movimiento;
      const tpl = move ? ((await loadCoach().catch(() => null))?.EXERCISES[move] ?? null) : null;
      return { suggestion: r.suggestion, source: { url: url.trim() }, tpl, measured: null };
    });
  }

  function fromFile(file: File | undefined) {
    if (!file) return;
    const problem = (ACCEPTED_VIDEO as readonly string[]).includes(file.type) ? validateMediaFile(file.type, file.size) : 'Usa un video MP4 o WebM.';
    if (problem) return setError(problem);
    void run('file', async () => {
      // El video se sigue aquí mientras Gemini lo mira: qué movimiento es lo dice Gemini; los números, la medición.
      const pose = trackVideo(file, setPct).catch(() => null);
      const r = await suggestFile(file);
      if (!r.ok) return r.error;
      const move = r.suggestion.tipo_dosis === 'reps' ? r.suggestion.movimiento : null;
      const coach = await loadCoach().catch(() => null);
      const tpl = (move && coach?.EXERCISES[move]) || null;
      let measured: Measured | null = null;
      if (coach && tpl && isFrontal(tpl) === (r.suggestion.vista === 'frente')) {
        const p = await pose;
        const series = p && coach.videoAngles(p.frames, tpl, p.w, p.h);
        if (series && series.seen >= MIN_SEEN) measured = coach.measureReps(series.samples, tpl);
      }
      return { suggestion: r.suggestion, source: { file }, tpl, measured };
    });
  }

  if (running) {
    return (
      <Card className="flex flex-col gap-gutter-sm">
        <h2 className="text-title-lg text-on-surface" role="status">
          Analizando el video…
        </h2>
        <p className="text-body-md text-on-surface-variant">
          {running === 'url' ? 'Gemini está mirando el video y redactando el nombre y los pasos.' : `Siguiendo la pose en tu navegador: ${pct}%. Mientras, Gemini redacta el nombre y los pasos.`} Puede tardar un par de minutos; no cierres esta página.
        </p>
      </Card>
    );
  }
  if (done) {
    return (
      <Card className="flex flex-wrap items-center gap-gutter-md">
        <div className="min-w-60 flex-1" role="status">
          <h2 className="text-title-lg text-on-surface">Listo: llené el formulario desde el video</h2>
          <p className="text-body-md text-on-surface-variant">
            {done} Lo marcado <Sug on /> no lo ha revisado nadie.
          </p>
        </div>
        <Button variant="secondary" small onClick={() => setDone(null)}>
          Usar otro video
        </Button>
      </Card>
    );
  }
  return (
    <Card className="flex flex-col gap-gutter-md">
      <div>
        <h2 className="text-title-lg text-on-surface">Empezar desde un video</h2>
        <p className="text-body-md text-on-surface-variant">Lleno el nombre, los pasos y la cámara; tú revisas y ajustas la dosis. El video se envía a Gemini, de Google, para analizarlo.</p>
      </div>
      <div className="grid gap-gutter-lg sm:grid-cols-2">
        <div className="flex flex-col gap-gutter-sm">
          <Input
            label="Link de YouTube"
            hint="Solo videos públicos. Llena textos y movimiento; la cámara queda con los valores de partida."
            type="url"
            placeholder="https://youtu.be/..."
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            onKeyDown={(e) => {
              if (e.key !== 'Enter') return;
              e.preventDefault();
              fromLink();
            }}
          />
          <Button variant="secondary" small className="self-start" onClick={fromLink}>
            Analizar
          </Button>
        </div>
        <div className="flex flex-col gap-gutter-sm">
          <span className="text-label-md text-on-surface">Video propio</span>
          <label className={`${buttonClasses('secondary')} cursor-pointer self-start focus-within:outline-2 focus-within:outline-offset-2`}>
            Subir video
            <input
              type="file"
              className="sr-only"
              accept={ACCEPTED_VIDEO.join(',')}
              onChange={(e) => {
                fromFile(e.target.files?.[0]);
                e.target.value = '';
              }}
            />
          </label>
          <p className="text-label-md text-on-surface">Solo videos del equipo, nunca de pacientes.</p>
          <Hint>MP4 o WebM, máx. 50 MB. Además mide recorrido y ritmo: grábalo de perfil (de frente si es hombro), cuerpo entero, 3 a 5 repeticiones.</Hint>
        </div>
      </div>
      <ErrorText>{error ?? undefined}</ErrorText>
    </Card>
  );
}

/** Lleva el video al servidor por la carpeta temporal del usuario: por Vercel no pasan archivos de más de 4,5 MB. */
async function suggestFile(file: File) {
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false as const, error: 'Tu sesión expiró. Vuelve a ingresar.' };
  const path = tmpPathFor(user.id, file.type);
  const bucket = supabase.storage.from(MEDIA_BUCKET);
  const { error } = await bucket.upload(path, file, { contentType: file.type });
  if (error) return { ok: false as const, error: 'No se pudo subir el video. Inténtalo de nuevo.' };
  try {
    return await analyzeVideo({ path });
  } catch (e) {
    await bucket.remove([path]); // el servidor lo borra siempre; esto cubre que no haya alcanzado a responder
    throw e;
  }
}
