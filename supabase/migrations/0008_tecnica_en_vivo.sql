-- Técnica en vivo: el tratante marca qué ejercicios se pueden hacer con la cámara y el paciente guarda
-- solo las cifras de cada serie (sin video ni imágenes).

-- Ejercicio de la biblioteca que usa el modo cámara (null = sin cámara).
alter table public.exercises
  add column camera_key text
    constraint exercises_camera_key_allowed check (camera_key in ('sentadilla', 'sentarsePararse', 'curl', 'abduccion'));

-- Cifras de las series hechas con cámara en ese registro diario: { "series": [ ... ] }.
-- Tope de tamaño para que nadie use la columna para guardar otra cosa.
alter table public.completions
  add column camera_metrics jsonb
    constraint completions_camera_metrics_object check (camera_metrics is null or jsonb_typeof(camera_metrics) = 'object')
    constraint completions_camera_metrics_size check (camera_metrics is null or pg_column_size(camera_metrics) <= 32000);
