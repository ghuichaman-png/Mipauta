'use client';

import { BODY_REGIONS, CAMERA_KEYS, CAMERA_LABELS, CAMERA_PRESETS, type CameraKey } from '@app/shared';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import { Button, buttonClasses, Chip, Input, MediaThumb, Select, Textarea } from '@/components/ui';
import type { ExerciseRow } from '@/lib/db';
import { ACCEPTED_IMAGE, ACCEPTED_VIDEO, MEDIA_BUCKET, storagePathFor } from '@/lib/storage';
import { createClient } from '@/lib/supabase/client';
import { attachExerciseMedia, createExercise, updateExercise } from './actions';

type MediaType = ExerciseRow['media_type'];

const MEDIA_OPTIONS: { value: MediaType; label: string }[] = [
  { value: 'video_upload', label: 'Subir video' },
  { value: 'video_link', label: 'Link de video' },
  { value: 'image', label: 'Imagen' },
];

/** `camera` abre el formulario de creación ya preparado para un movimiento que la cámara sabe seguir. */
export function ExerciseForm({ exercise, camera, cancelHref }: { exercise?: ExerciseRow; camera?: CameraKey; cancelHref: string }) {
  const preset = camera ? CAMERA_PRESETS[camera] : undefined;
  const router = useRouter();
  const [mediaType, setMediaType] = useState<MediaType>(exercise?.media_type ?? (camera ? 'image' : 'video_link'));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [pending, setPending] = useState(false);
  // Vista previa local del recorte 4:3 de la imagen elegida (no se sube hasta guardar).
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  function onFileChange(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    setPreviewUrl(file && mediaType === 'image' && file.type.startsWith('image/') ? URL.createObjectURL(file) : null);
  }

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const fd = new FormData(form);
    const file = fd.get('file');
    fd.delete('file'); // el archivo sube directo a Storage; no viaja por la Server Action
    fd.set('media_type', mediaType);
    const upload = mediaType !== 'video_link' && file instanceof File && file.size > 0 ? file : null;

    setPending(true);
    setErrors({});
    const result = exercise ? await updateExercise(exercise.id, fd) : await createExercise(fd);
    if (!result.ok) {
      setErrors(result.errors);
      setPending(false);
      return;
    }

    if (upload) {
      const target = storagePathFor(result.id, upload.name, upload.type, upload.size);
      if (!target.ok) {
        setErrors({ file: `${target.error} El ejercicio se guardó sin archivo.` });
        setPending(false);
        return;
      }
      const { error } = await createClient().storage.from(MEDIA_BUCKET).upload(target.path, upload, { contentType: upload.type });
      const attached = error ? null : await attachExerciseMedia(result.id, target.path);
      if (!attached?.ok) {
        setErrors({ file: 'No se pudo subir el archivo. El ejercicio se guardó; edítalo para intentar de nuevo.' });
        setPending(false);
        return;
      }
    }
    router.push(`/biblioteca/${result.id}`);
    router.refresh();
  }

  const accept = (mediaType === 'video_upload' ? ACCEPTED_VIDEO : ACCEPTED_IMAGE).join(',');

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-gutter-md">
      <div className="grid grid-cols-1 gap-gutter-md md:grid-cols-2">
        <Input label="Nombre del ejercicio" name="title" required maxLength={80} defaultValue={exercise?.title ?? preset?.title} error={errors.title} />
        <Select label="Zona corporal" name="body_region" required defaultValue={exercise?.body_region ?? preset?.body_region ?? ''} error={errors.body_region}>
          <option value="" disabled>
            Selecciona una zona
          </option>
          {BODY_REGIONS.map((r) => (
            <option key={r}>{r}</option>
          ))}
        </Select>
      </div>
      <Textarea label="Descripción" name="description" rows={3} maxLength={500} defaultValue={exercise?.description ?? ''} error={errors.description} />
      <div className="grid grid-cols-2 gap-gutter-md md:grid-cols-4">
        <Input label="Fase" name="phase_label" placeholder="Fase 2" maxLength={30} defaultValue={exercise?.phase_label ?? ''} error={errors.phase_label} />
        <Input label="Series" name="default_sets" type="number" min={1} max={50} className="font-mono" defaultValue={exercise?.default_sets ?? ''} error={errors.default_sets} />
        <Input label="Repeticiones" name="default_reps" type="number" min={1} max={50} className="font-mono" defaultValue={exercise?.default_reps ?? ''} error={errors.default_reps} />
        <Input label="Pausa (segundos)" name="hold_seconds" type="number" min={0} max={300} className="font-mono" defaultValue={exercise?.hold_seconds ?? ''} error={errors.hold_seconds} />
      </div>
      <Input label="Indicación de ejecución" name="execution_hint" maxLength={80} placeholder="Pausa 3s arriba" defaultValue={exercise?.execution_hint ?? ''} error={errors.execution_hint} />
      <Select
        label="Revisión de técnica con cámara"
        name="camera_key"
        defaultValue={exercise?.camera_key ?? camera ?? ''}
        hint="La cámara cuenta repeticiones de estos 4 movimientos. No sirve para ejercicios isométricos (sostener una posición)."
        error={errors.camera_key}
      >
        <option value="">Sin cámara</option>
        {CAMERA_KEYS.map((k) => (
          <option key={k} value={k}>
            {CAMERA_LABELS[k]}
          </option>
        ))}
      </Select>
      <Textarea
        label="Pasos de ejecución"
        name="instructions"
        rows={4}
        hint="Un paso por línea (máximo 10)."
        defaultValue={exercise?.instructions?.join('\n') ?? ''}
        error={errors.instructions}
      />

      <fieldset className="flex flex-col gap-gutter-sm">
        <legend className="mb-gutter-xs text-label-md text-on-surface">Medio</legend>
        <div className="flex flex-wrap gap-gutter-sm">
          {MEDIA_OPTIONS.map((o) => (
            <Chip
              key={o.value}
              selected={mediaType === o.value}
              onClick={() => {
                setMediaType(o.value);
                setPreviewUrl(null);
              }}
            >
              {o.label}
            </Chip>
          ))}
        </div>
        {mediaType === 'video_link' ? (
          <Input
            label="Link (YouTube o Google Drive)"
            name="media_url"
            type="url"
            placeholder="https://youtu.be/..."
            defaultValue={exercise?.media_url ?? ''}
            error={errors.media_url}
          />
        ) : (
          <Input
            label={mediaType === 'video_upload' ? 'Archivo de video (MP4 o WebM, máx. 50 MB)' : 'Archivo de imagen (JPG, PNG o WebP, máx. 50 MB)'}
            name="file"
            type="file"
            accept={accept}
            onChange={onFileChange}
            hint={exercise?.storage_path ? 'Ya hay un archivo cargado; elige otro solo si quieres reemplazarlo.' : undefined}
            error={errors.file}
          />
        )}
        {mediaType === 'image' && previewUrl && (
          <figure className="flex max-w-xs flex-col gap-1.5">
            <MediaThumb src={previewUrl} region={null} className="rounded-lg border border-outline-variant" />
            <figcaption className="text-label-sm font-normal text-on-surface-variant">Vista previa del recorte 4:3</figcaption>
          </figure>
        )}
      </fieldset>

      {errors._form && (
        <p role="alert" className="text-body-md text-error-ink">
          {errors._form}
        </p>
      )}
      <div className="flex items-center gap-gutter-sm">
        <Button type="submit" disabled={pending}>
          {pending ? 'Guardando…' : exercise ? 'Guardar cambios' : 'Crear ejercicio'}
        </Button>
        <Link href={cancelHref} className={buttonClasses('ghost')}>
          Cancelar
        </Link>
      </div>
    </form>
  );
}
