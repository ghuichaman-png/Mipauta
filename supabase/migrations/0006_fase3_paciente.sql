-- Fase 3: dispositivos de paciente (identidad técnica, sin datos personales) y RLS de paciente.
-- El dispositivo es un usuario Auth técnico creado por la Edge Function canjear-qr (service role).
-- Las políticas se SUMAN a las del equipo (permissive): un dispositivo nunca es miembro del equipo.

create table public.patient_devices (
  user_id uuid primary key references auth.users (id) on delete cascade,
  patient_id uuid not null references public.patients (id),
  active boolean not null default true,
  linked_at timestamptz not null default now()
);
create index patient_devices_patient_idx on public.patient_devices (patient_id);

alter table public.patient_devices enable row level security;

-- Sin insert/update/delete para authenticated: solo la Edge Function (service role).
create policy patient_devices_select_own on public.patient_devices for select to authenticated
  using (user_id = auth.uid());
create policy patient_devices_select_team on public.patient_devices for select to authenticated
  using (private.can_write_patient(patient_id));

-- completions: sensaciones y fecha de última edición.
alter table public.completions
  add column sensations text[]
    constraint completions_sensations_allowed check (
      sensations <@ array['sin_dolor', 'tirantez_leve', 'fatiga_muscular', 'molestia_articular', 'inestabilidad']::text[]
    ),
  add column updated_at timestamptz default now();

-- Paciente del dispositivo autenticado: solo si el dispositivo está activo y el paciente también.
create function private.my_patient_id() returns uuid
  language sql stable security definer set search_path = ''
as $$
  select d.patient_id
  from public.patient_devices d
  join public.patients p on p.id = d.patient_id
  where d.user_id = auth.uid() and d.active and p.active
  limit 1
$$;

create function private.today_cl() returns date
  language sql stable set search_path = ''
as $$
  select (now() at time zone 'America/Santiago')::date
$$;

-- patients / plans / plan_items: solo lectura de lo propio.
create policy patients_select_device on public.patients for select to authenticated
  using (id = private.my_patient_id());

create policy plans_select_device on public.plans for select to authenticated
  using (patient_id = private.my_patient_id());

create policy plan_items_select_device on public.plan_items for select to authenticated
  using (exists (select 1 from public.plans pl where pl.id = plan_id and pl.patient_id = private.my_patient_id()));

-- exercises: solo los que están en una pauta del paciente.
create policy exercises_select_device on public.exercises for select to authenticated
  using (exists (
    select 1 from public.plan_items pi join public.plans pl on pl.id = pi.plan_id
    where pi.exercise_id = exercises.id and pl.patient_id = private.my_patient_id()
  ));

-- team_members: solo el tratante (dueño del paciente), para mostrar su nombre.
create policy team_members_select_device on public.team_members for select to authenticated
  using (user_id = (select p.owner_id from public.patients p where p.id = private.my_patient_id()));

-- completions: el paciente lee las suyas y escribe dentro de la ventana [hoy-7, hoy] y del rango de la pauta.
-- (El chequeo "día programado" lo hace la app.)
create policy completions_select_device on public.completions for select to authenticated
  using (exists (
    select 1 from public.plan_items pi join public.plans pl on pl.id = pi.plan_id
    where pi.id = plan_item_id and pl.patient_id = private.my_patient_id()
  ));
create policy completions_insert_device on public.completions for insert to authenticated
  with check (exists (
    select 1 from public.plan_items pi join public.plans pl on pl.id = pi.plan_id
    where pi.id = plan_item_id
      and pl.patient_id = private.my_patient_id()
      and session_date between private.today_cl() - 7 and private.today_cl()
      and session_date between pl.start_date and pl.end_date
  ));
create policy completions_update_device on public.completions for update to authenticated
  using (exists (
    select 1 from public.plan_items pi join public.plans pl on pl.id = pi.plan_id
    where pi.id = plan_item_id and pl.patient_id = private.my_patient_id()
  ))
  with check (exists (
    select 1 from public.plan_items pi join public.plans pl on pl.id = pi.plan_id
    where pi.id = plan_item_id
      and pl.patient_id = private.my_patient_id()
      and session_date between private.today_cl() - 7 and private.today_cl()
      and session_date between pl.start_date and pl.end_date
  ));

-- Grants como en 0003: authenticated solo lee patient_devices; anon nada.
revoke all on public.patient_devices from anon;
revoke all on public.patient_devices from authenticated;
grant select on public.patient_devices to authenticated;
revoke execute on all functions in schema private from public, anon;
grant execute on all functions in schema private to authenticated;

-- Storage: el paciente descarga (URL firmada) solo los medios de ejercicios de su pauta.
do $$
begin
  if exists (select 1 from pg_namespace where nspname = 'storage') then
    create policy exercise_media_select_device on storage.objects for select to authenticated
      using (
        bucket_id = 'exercise-media'
        and exists (
          select 1
          from public.exercises e
          join public.plan_items pi on pi.exercise_id = e.id
          join public.plans pl on pl.id = pi.plan_id
          where e.storage_path = name and pl.patient_id = private.my_patient_id()
        )
      );
  end if;
end $$;
