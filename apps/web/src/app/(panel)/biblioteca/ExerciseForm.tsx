'use client';

import { BODY_REGIONS, DOSE_LABELS, DOSE_TYPES, type CameraKey, type DoseType } from '@app/shared';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Button, buttonClasses, Card, Chip, Icon, Input, Textarea } from '@/components/ui';
import { useCoach } from '@/lib/coach';
import type { ExerciseRow } from '@/lib/db';
import { draftFrom, draftProblems, draftToExercise, draftToInput, hasFigure, rulesToDraft, SECTIONS, type ExerciseDraft } from '@/lib/exerciseDraft';
import { ACCEPTED_IMAGE, ACCEPTED_VIDEO, MEDIA_BUCKET, storagePathFor, validateMediaFile } from '@/lib/storage';
import { createClient } from '@/lib/supabase/client';
import { applySuggestion } from '@/lib/videoSuggestion';
import { attachExerciseMedia, createExercise, updateExercise } from './actions';
import { CameraSection } from './CameraSection';
import { choiceClasses, ErrorText, Hint, Label, Section, Switch } from './formParts';
import { PatientPhone } from './PatientPhone';
import { VideoStart, type VideoResult } from './VideoStart';

const MEDIA_OPTIONS: { value: ExerciseRow['media_type']; label: string }[] = [
  { value: 'video_link', label: 'Link' },
  { value: 'video_upload', label: 'Subir video' },
  { value: 'image', label: 'Imagen' },
];
const DOSE_HELP: Record<DoseType, string> = {
  reps: 'Series × repeticiones. Ej.: 3×10',
  tiempo: 'Series × segundos haciendo el movimiento. Ej.: 3×30 s',
  sostener: 'Isométrico: series × segundos quieto. Ej.: 4×20 s',
};
const MAX_STEPS = 10;

interface Props {
  exercise?: ExerciseRow;
  /** Abre el formulario con este movimiento ya elegido, con figura y cámara. */
  camera?: CameraKey;
  cancelHref: string;
  /** URL firmada del archivo ya subido, para la vista previa. */
  savedFileUrl?: string | null;
  /** Muestra "Empezar desde un video" (requiere la clave de Gemini en el servidor). */
  fromVideo?: boolean;
}

export function ExerciseForm({ exercise, camera, cancelHref, savedFileUrl, fromVideo = false }: Props) {
  const router = useRouter();
  const coach = useCoach();
  const [d, setD] = useState<ExerciseDraft>(() => draftFrom(exercise, camera));
  const [touched, setTouched] = useState<Set<string>>(new Set());
  const [showAll, setShowAll] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [fileUrl, setFileUrl] = useState<string | null>(null);
  const [failed, setFailed] = useState<Record<string, string>>({});
  const [pending, setPending] = useState(false);
  // Si el ejercicio se creó pero falló la subida, el siguiente intento lo actualiza en vez de crear otro.
  const savedId = useRef(exercise?.id);
  const stepsRef = useRef<HTMLOListElement>(null);

  // Las reglas guardadas se completan con la plantilla (avisos apagados) cuando carga coach.js.
  const stored = exercise?.camera_rules;
  const storedKey = exercise?.camera_key as CameraKey | null | undefined;
  useEffect(() => {
    if (coach && stored && storedKey) setD((x) => (x.rules ? x : { ...x, rules: rulesToDraft(stored, coach.EXERCISES[storedKey]) }));
  }, [coach, stored, storedKey]);

  useEffect(() => {
    if (!file) return setFileUrl(null);
    const url = URL.createObjectURL(file);
    setFileUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  /** Cambia el borrador; `edited` son las marcas "Sugerido" que se quitan. */
  function set(patch: Partial<ExerciseDraft>, ...edited: string[]) {
    const keys = [...Object.keys(patch), ...edited];
    setD((x) => ({ ...x, ...patch, sug: patch.sug ?? x.sug.filter((k) => !keys.includes(k)) }));
    setFailed({});
  }
  const touch = (key: string) => setTouched((t) => (t.has(key) ? t : new Set(t).add(key)));

  const problems = useMemo(() => {
    const p = draftProblems(d);
    if (fileError) p.file = fileError;
    return p;
  }, [d, fileError]);
  const missing = Object.keys(problems).length;
  const err = (key: string) => failed[key] ?? (touched.has(key) || showAll ? problems[key] : undefined);
  const sectionOk = (fields: readonly string[]) => !fields.some((f) => problems[f]);

  const ex = coach && d.move ? draftToExercise(hasFigure(d) ? d.rules : null, coach.EXERCISES[d.move]) : null;
  const sameMedia = d.media === exercise?.media_type;
  const preview = fileUrl ?? (sameMedia ? (savedFileUrl ?? null) : null);

  function chooseFile(f: File | undefined) {
    if (!f) return;
    const accepted: readonly string[] = d.media === 'video_upload' ? ACCEPTED_VIDEO : ACCEPTED_IMAGE;
    const problem = validateMediaFile(f.type, f.size) ?? (accepted.includes(f.type) ? null : 'Ese archivo no es del tipo elegido.');
    setFileError(problem);
    setFile(problem ? null : f);
    touch('file');
  }

  function fillFromVideo({ suggestion, source, tpl, measured }: VideoResult) {
    setD((x) => applySuggestion(x, suggestion, source, tpl, measured));
    setFile('file' in source ? source.file : null);
    setFileError(null);
    setFailed({});
  }

  function showMissing() {
    setShowAll(true);
    const section = SECTIONS.find((s) => !sectionOk(s.fields));
    document.getElementById(`s-${section?.id}`)?.scrollIntoView({ behavior: 'smooth' });
  }

  async function save() {
    setPending(true);
    setFailed({});
    try {
      const input = draftToInput(d);
      const result = savedId.current ? await updateExercise(savedId.current, input) : await createExercise(input);
      if (!result.ok) return setFailed(result.errors);
      savedId.current = result.id;
      if (file && d.media !== 'video_link') {
        const target = storagePathFor(result.id, file.name, file.type, file.size);
        if (!target.ok) return setFailed({ file: `${target.error} El ejercicio se guardó sin archivo.` });
        const { error } = await createClient().storage.from(MEDIA_BUCKET).upload(target.path, file, { contentType: file.type });
        const attached = error ? null : await attachExerciseMedia(result.id, target.path);
        if (!attached?.ok) return setFailed({ file: 'No se pudo subir el archivo. El ejercicio se guardó: vuelve a intentarlo con el botón de abajo.' });
      }
      router.push(`/biblioteca/${result.id}`);
      router.refresh();
    } catch {
      setFailed({ _form: 'No se pudo guardar. Revisa tu conexión e inténtalo de nuevo.' });
    } finally {
      setPending(false);
    }
  }

  const setStep = (i: number, value: string) => set({ pasos: d.pasos.map((p, j) => (j === i ? value : p)) });
  function moveStep(i: number, by: -1 | 1) {
    const pasos = [...d.pasos];
    [pasos[i], pasos[i + by]] = [pasos[i + by]!, pasos[i]!];
    set({ pasos });
  }
  function addStep() {
    set({ pasos: [...d.pasos, ''] });
    requestAnimationFrame(() => stepsRef.current?.querySelector<HTMLInputElement>('li:last-child input')?.focus());
  }

  const numberField = (key: 'sets' | 'reps' | 'pausa' | 'dur' | 'hold', label: string, errorKey: string, min: number, max: number, hint?: string) => (
    <Input
      label={label}
      hint={hint}
      type="number"
      inputMode="numeric"
      min={min}
      max={max}
      value={d[key]}
      error={err(errorKey)}
      onChange={(e) => set({ [key]: e.target.value }, 'tipo')}
      onBlur={() => touch(errorKey)}
    />
  );

  const body: Record<(typeof SECTIONS)[number]['id'], React.ReactNode> = {
    basico: (
      <>
        <Input
          label={<Label sug={d.sug.includes('title')}>Nombre del ejercicio</Label>}
          maxLength={80}
          placeholder="Sentadilla a silla"
          value={d.title}
          error={err('title')}
          onChange={(e) => set({ title: e.target.value })}
          onBlur={() => touch('title')}
        />
        <div role="group" aria-labelledby="zona" className="flex flex-col gap-gutter-sm">
          <span id="zona" className="text-label-md text-on-surface">
            <Label sug={d.sug.includes('zona')}>Zona corporal</Label>
          </span>
          <div className="flex flex-wrap gap-gutter-sm">
            {BODY_REGIONS.map((z) => (
              <Chip key={z} selected={d.zona === z} onClick={() => set({ zona: z })}>
                {z}
              </Chip>
            ))}
          </div>
          <ErrorText>{err('body_region')}</ErrorText>
        </div>
        <Input label="Fase" hint="Opcional. Se muestra junto a la zona en la biblioteca." maxLength={30} placeholder="Fase 2" value={d.fase} error={err('phase_label')} onChange={(e) => set({ fase: e.target.value })} />
      </>
    ),
    dosis: (
      <>
        {d.sug.includes('tipo') && (
          <Hint>
            <Label sug>Tipo y dosis sugeridos por el video.</Label> La dosis la decides tú: revísala antes de crear.
          </Hint>
        )}
        <div className="grid gap-2.5 sm:grid-cols-3">
          {DOSE_TYPES.map((t) => (
            <button key={t} type="button" aria-pressed={d.tipo === t} onClick={() => set({ tipo: t })} className={`flex flex-col gap-1 p-3.5 ${choiceClasses(d.tipo === t)}`}>
              <span className="text-title-md">{DOSE_LABELS[t]}</span>
              <span className="text-label-sm font-normal opacity-80">{DOSE_HELP[t]}</span>
            </button>
          ))}
        </div>
        <div className="grid grid-cols-2 gap-gutter-md sm:grid-cols-3">
          {numberField('sets', 'Series', 'default_sets', 1, 50)}
          {d.tipo === 'reps' && numberField('reps', 'Repeticiones', 'default_reps', 1, 50)}
          {d.tipo === 'reps' && numberField('pausa', 'Pausa en cada repetición (s)', 'hold_seconds', 0, 300, 'Opcional. Ej.: 3 s arriba.')}
          {d.tipo === 'tiempo' && numberField('dur', 'Segundos por serie', 'default_duration_seconds', 5, 3600)}
          {d.tipo === 'sostener' && numberField('hold', 'Segundos que sostiene', 'hold_seconds', 1, 300)}
        </div>
        <Hint>Es la dosis que se propone al agregarlo a una pauta. En cada paciente se puede cambiar.</Hint>
      </>
    ),
    medio: (
      <>
        <div role="group" aria-label="Tipo de medio" className="flex flex-wrap gap-gutter-sm">
          {MEDIA_OPTIONS.map((o) => (
            <Chip
              key={o.value}
              selected={d.media === o.value}
              onClick={() => {
                if (o.value === d.media) return;
                set({ media: o.value });
                setFile(null);
                setFileError(null);
              }}
            >
              {o.label}
            </Chip>
          ))}
        </div>
        {d.media === 'video_link' ? (
          <Input
            label="Link de YouTube o Google Drive"
            type="url"
            placeholder="https://youtu.be/..."
            hint="El paciente lo ve dentro de la app. Si aún no tienes video, elige «Imagen» o «Subir video» y agrégalo después."
            value={d.url}
            error={err('media_url')}
            onChange={(e) => set({ url: e.target.value })}
            onBlur={() => touch('media_url')}
          />
        ) : (
          <div className="flex flex-wrap items-center gap-gutter-md rounded-md border-2 border-dashed border-outline-variant p-gutter-md">
            <div className="grid aspect-[4/3] w-40 place-items-center overflow-hidden rounded-control bg-surface-container text-label-sm text-on-surface-variant">
              {!preview ? (
                'Sin archivo'
              ) : d.media === 'video_upload' ? (
                <video src={preview} muted playsInline loop autoPlay className="h-full w-full object-cover" />
              ) : (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={preview} alt="Vista previa" className="h-full w-full object-cover" />
              )}
            </div>
            <div className="flex min-w-0 flex-1 flex-col gap-gutter-sm">
              <label className={`${buttonClasses('secondary')} cursor-pointer self-start focus-within:outline-2 focus-within:outline-offset-2`}>
                {preview ? 'Cambiar' : 'Elegir'} {d.media === 'video_upload' ? 'video' : 'imagen'}
                <input
                  key={d.media}
                  type="file"
                  className="sr-only"
                  accept={(d.media === 'video_upload' ? ACCEPTED_VIDEO : ACCEPTED_IMAGE).join(',')}
                  onChange={(e) => {
                    chooseFile(e.target.files?.[0]);
                    e.target.value = '';
                  }}
                />
              </label>
              <Hint>{d.media === 'video_upload' ? 'MP4 o WebM' : 'JPG, PNG o WebP'}, máx. 50 MB. La lista lo muestra recortado a 4:3. Puedes crear el ejercicio y subirlo después.</Hint>
              <ErrorText>{err('file')}</ErrorText>
            </div>
          </div>
        )}
      </>
    ),
    indic: (
      <>
        <Input
          label={
            <Label sug={d.sug.includes('hint')} count={d.hint.length} max={80}>
              Frase corta
            </Label>
          }
          hint="Se ve en la lista del paciente."
          maxLength={80}
          placeholder="Baja lento, sube con fuerza"
          value={d.hint}
          error={err('execution_hint')}
          onChange={(e) => set({ hint: e.target.value })}
        />
        <div className="flex flex-col gap-gutter-sm">
          <h3 className="text-label-md text-on-surface">
            <Label sug={d.sug.includes('pasos')} count={d.pasos.length} max={MAX_STEPS}>
              Pasos
            </Label>
          </h3>
          <ol ref={stepsRef} className="flex flex-col gap-gutter-sm">
            {d.pasos.map((p, i) => (
              <li key={i} className="grid grid-cols-[24px_minmax(0,1fr)_auto] items-center gap-gutter-sm">
                <span aria-hidden="true" className="text-center font-display text-[24px] leading-none">
                  {i + 1}
                </span>
                <Input aria-label={`Paso ${i + 1}`} maxLength={200} value={p} onChange={(e) => setStep(i, e.target.value)} />
                <span className="flex">
                  <StepButton icon="arrow_upward" label={`Subir paso ${i + 1}`} disabled={i === 0} onClick={() => moveStep(i, -1)} />
                  <StepButton icon="arrow_downward" label={`Bajar paso ${i + 1}`} disabled={i === d.pasos.length - 1} onClick={() => moveStep(i, 1)} />
                  <StepButton icon="close" label={`Borrar paso ${i + 1}`} onClick={() => set({ pasos: d.pasos.filter((_, j) => j !== i) })} />
                </span>
              </li>
            ))}
          </ol>
          <Button variant="secondary" small icon="add" className="self-start" disabled={d.pasos.length >= MAX_STEPS} onClick={addStep}>
            Agregar paso
          </Button>
          <ErrorText>{err('instructions')}</ErrorText>
        </div>
        <Textarea
          label={
            <Label sug={d.sug.includes('desc')} count={d.desc.length} max={500}>
              Precauciones
            </Label>
          }
          hint="Opcional. Va al final, después de los pasos."
          rows={2}
          maxLength={500}
          placeholder="Si te duele sobre 5, baja menos."
          value={d.desc}
          error={err('description')}
          onChange={(e) => set({ desc: e.target.value })}
        />
        {d.needsReview && (
          <>
            <Switch checked={d.reviewed} onChange={(reviewed) => set({ reviewed })} title="Revisé las indicaciones" sub="Las redactó la IA a partir del video. Hay que leerlas antes de guardar el ejercicio." />
            <ErrorText>{err('reviewed')}</ErrorText>
          </>
        )}
      </>
    ),
    camara: <CameraSection d={d} coach={coach} ex={ex} err={err} set={set} touch={touch} />,
  };

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (missing) showMissing();
        else if (!pending) void save();
      }}
      noValidate
    >
      {fromVideo && (
        <div className="mb-gutter-lg max-w-6xl">
          <VideoStart onResult={fillFromVideo} />
        </div>
      )}
      <div className="grid max-w-6xl items-start gap-gutter-lg min-[980px]:grid-cols-[minmax(0,1fr)_340px]">
        <Card className="flex flex-col gap-gutter-lg max-sm:p-gutter-md">
          {SECTIONS.map((s, i) => (
            <Section key={s.id} id={s.id} n={i + 1} name={s.name} sub={s.sub} ok={sectionOk(s.fields)}>
              {body[s.id]}
            </Section>
          ))}
        </Card>
        <PatientPhone d={d} coach={coach} ex={ex} file={preview} />
      </div>

      <div className="sticky bottom-0 z-10 -mx-gutter-lg mt-gutter-lg flex flex-wrap items-center gap-gutter-sm border-t border-outline-variant bg-surface-container-lowest px-gutter-lg py-3 md:-mx-gutter-xl md:px-gutter-xl">
        <div className="min-w-0 flex-1 text-body-md text-on-surface-variant" role="status">
          {Object.keys(failed).length > 0 ? (
            <span className="text-error-ink">{failed._form ?? failed.file ?? 'Hay campos que corregir.'}</span>
          ) : missing ? (
            <button type="button" onClick={showMissing} className="min-h-10 text-left underline underline-offset-4 hover:text-on-surface">
              Falta corregir {missing} {missing === 1 ? 'campo' : 'campos'}
            </button>
          ) : d.media !== 'video_link' && !preview ? (
            'Listo para guardar. El archivo se puede subir después.'
          ) : (
            'Listo para guardar.'
          )}
        </div>
        <Link href={cancelHref} className={buttonClasses('ghost')}>
          Cancelar
        </Link>
        <Button type="submit" variant="accent" disabled={pending || missing > 0}>
          {pending ? 'Guardando…' : exercise ? 'Guardar cambios' : 'Crear ejercicio'}
        </Button>
      </div>
    </form>
  );
}

function StepButton({ icon, label, disabled, onClick }: { icon: string; label: string; disabled?: boolean; onClick: () => void }) {
  return (
    <button type="button" aria-label={label} title={label} disabled={disabled} onClick={onClick} className="grid h-10 w-9 place-items-center rounded-btn-sm text-on-surface-variant hover:bg-surface-container hover:text-on-surface disabled:opacity-30">
      <Icon name={icon} size={18} />
    </button>
  );
}
