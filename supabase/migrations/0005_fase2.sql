-- Fase 2: biblioteca de ejercicios, código de paciente automático, revocación de QR y Storage.

-- exercises: campos de dosificación y presentación
alter table public.exercises
  add column phase_label text,
  add column default_sets int,
  add column default_reps int,
  add column hold_seconds int,
  add column execution_hint text check (char_length(execution_hint) <= 80),
  add column instructions text[],
  add column created_at timestamptz not null default now(),
  add column active boolean not null default true;

-- Solo el creador (kinesiólogo) o coordinador/admin editan. Sin delete: se usa active = false.
drop policy exercises_update on public.exercises;
create policy exercises_update on public.exercises for update to authenticated
  using (
    private.is_role(array['coordinador', 'admin']::public.team_role[])
    or (created_by = auth.uid() and private.is_role(array['kinesiologo']::public.team_role[]))
  )
  with check (
    private.is_role(array['coordinador', 'admin']::public.team_role[])
    or (created_by = auth.uid() and private.is_role(array['kinesiologo']::public.team_role[]))
  );

-- plan_items: mantención y orden
alter table public.plan_items
  add column hold_seconds int,
  add column position int not null default 0;

-- Código de paciente por secuencia (sin colisión entre inserciones concurrentes).
create sequence public.patient_code_seq;
select setval(
  'public.patient_code_seq',
  coalesce((select max(substring(code from 5)::int) from public.patients), 0) + 1,
  false
);
alter table public.patients
  alter column code set default ('TRX-' || lpad(nextval('public.patient_code_seq')::text, 4, '0'));
grant usage, select on sequence public.patient_code_seq to authenticated;

-- device_links: el PIN lo fija el paciente en Fase 3; los QR se pueden revocar.
alter table public.device_links
  alter column pin_hash drop not null,
  add column revoked_at timestamptz,
  add column created_at timestamptz not null default now(),
  add column created_by uuid;

-- Storage: bucket privado para medios de ejercicios (se omite donde no existe el schema storage).
do $$
begin
  if exists (select 1 from pg_namespace where nspname = 'storage') then
    insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    values (
      'exercise-media', 'exercise-media', false, 52428800,
      array['video/mp4', 'video/webm', 'image/jpeg', 'image/png', 'image/webp']
    )
    on conflict (id) do nothing;

    create policy exercise_media_select on storage.objects for select to authenticated
      using (
        bucket_id = 'exercise-media'
        and private.is_role(array['kinesiologo', 'coordinador', 'jefatura', 'admin']::public.team_role[])
      );
    create policy exercise_media_insert on storage.objects for insert to authenticated
      with check (
        bucket_id = 'exercise-media'
        and name like 'exercises/%'
        and private.is_role(array['kinesiologo', 'coordinador', 'admin']::public.team_role[])
      );
    -- Sobrescribir archivos existentes: solo coordinador/admin (cada subida usa un nombre uuid nuevo,
    -- así un kinesiólogo no puede reemplazar el video de un ejercicio ajeno).
    create policy exercise_media_update on storage.objects for update to authenticated
      using (
        bucket_id = 'exercise-media'
        and private.is_role(array['coordinador', 'admin']::public.team_role[])
      )
      with check (
        bucket_id = 'exercise-media'
        and name like 'exercises/%'
        and private.is_role(array['coordinador', 'admin']::public.team_role[])
      );
  end if;
end $$;
