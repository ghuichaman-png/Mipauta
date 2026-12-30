-- Creación de ejercicios: tipo de dosis, figura y cámara definidas por el tratante, y uso de IA.
-- camera_key pasa a significar "movimiento de la figura" (null = sin figura); camera_check, si además se revisa con cámara.

alter table public.exercises
  add column dose_type text not null default 'reps'
    constraint exercises_dose_type_allowed check (dose_type in ('reps', 'tiempo', 'sostener')),
  add column default_duration_seconds int
    constraint exercises_default_duration_range check (default_duration_seconds between 5 and 3600),
  add column camera_check boolean not null default false,
  -- Reglas del tratante, con el formato de EXERCISES en apps/web/public/tecnica/coach.js. null = valores de partida.
  add column camera_rules jsonb
    constraint exercises_camera_rules_object check (camera_rules is null or jsonb_typeof(camera_rules) = 'object')
    constraint exercises_camera_rules_size check (camera_rules is null or pg_column_size(camera_rules) <= 4000),
  add column ai_assisted boolean not null default false;

-- Un isométrico guardaba sus segundos en hold_seconds, sin repeticiones. Los que tienen cámara siguen como repeticiones.
update public.exercises set dose_type = 'sostener'
  where default_reps is null and hold_seconds is not null and camera_key is null;
-- Lo que ya usaba cámara la sigue usando.
update public.exercises set camera_check = true where camera_key is not null;

alter table public.exercises
  add constraint exercises_camera_needs_reps check (camera_key is null or dose_type = 'reps');

-- Análisis de video por persona, para el límite diario (audit_log solo la escribe el service role).
create table public.ai_usage (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references public.team_members (user_id),
  at timestamptz not null default now(),
  kind text not null check (kind in ('video'))
);
create index ai_usage_user_at_idx on public.ai_usage (user_id, at);
alter table public.ai_usage enable row level security;

create policy ai_usage_select_own on public.ai_usage for select to authenticated
  using (user_id = auth.uid());
create policy ai_usage_insert_own on public.ai_usage for insert to authenticated
  with check (
    user_id = auth.uid()
    and private.is_role(array['kinesiologo', 'coordinador', 'admin']::public.team_role[])
  );

-- La fecha la pone la base (sin permiso para escribirla) y nadie edita ni borra: así el límite no se esquiva.
revoke all on public.ai_usage from anon;
revoke all on public.ai_usage from authenticated;
grant select on public.ai_usage to authenticated;
grant insert (user_id, kind) on public.ai_usage to authenticated;

-- Storage: carpeta temporal propia (tmp/{usuario}/...) para llevar el video al servidor; se borra al terminar.
do $$
begin
  if exists (select 1 from pg_namespace where nspname = 'storage') then
    create policy exercise_media_tmp_insert on storage.objects for insert to authenticated
      with check (
        bucket_id = 'exercise-media'
        and name like 'tmp/' || auth.uid()::text || '/%'
        and private.is_role(array['kinesiologo', 'coordinador', 'admin']::public.team_role[])
      );
    create policy exercise_media_tmp_delete on storage.objects for delete to authenticated
      using (
        bucket_id = 'exercise-media'
        and name like 'tmp/' || auth.uid()::text || '/%'
        and private.is_role(array['kinesiologo', 'coordinador', 'admin']::public.team_role[])
      );
  end if;
end $$;
