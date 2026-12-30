-- Nombre del paciente cifrado en el navegador del tratante. La base solo guarda texto ilegible:
-- la llave se abre con la contraseña de cada persona y nunca llega aquí en claro (ver docs/nombres-cifrados.md).

-- Llave de cada integrante, envuelta con una clave derivada de su contraseña.
create table public.name_keys (
  user_id uuid primary key references public.team_members (user_id) on delete cascade,
  key_id uuid not null default gen_random_uuid(), -- cambia si se empieza de nuevo
  salt text not null check (length(salt) between 20 and 64),
  iterations int not null check (iterations >= 600000),
  wrapped_key text not null check (length(wrapped_key) between 60 and 200),
  created_at timestamptz not null default now()
);

-- Un nombre por paciente y por integrante: nadie lee los de otra persona, ni siquiera la administración.
-- Al borrar la llave se borran los nombres, que ya no se podrían abrir.
create table public.patient_names (
  user_id uuid not null default auth.uid() references public.name_keys (user_id) on delete cascade,
  patient_id uuid not null references public.patients (id) on delete cascade,
  ciphertext text not null check (length(ciphertext) between 40 and 400),
  updated_at timestamptz not null default now(),
  primary key (user_id, patient_id)
);
create index patient_names_patient_idx on public.patient_names (patient_id);

alter table public.name_keys enable row level security;
alter table public.patient_names enable row level security;

create policy name_keys_own on public.name_keys for all to authenticated
  using (user_id = auth.uid() and private.is_role(array['kinesiologo', 'coordinador', 'admin']::public.team_role[]))
  with check (user_id = auth.uid() and private.is_role(array['kinesiologo', 'coordinador', 'admin']::public.team_role[]));

create policy patient_names_own on public.patient_names for all to authenticated
  using (user_id = auth.uid() and private.can_write_patient(patient_id))
  with check (user_id = auth.uid() and private.can_write_patient(patient_id));

revoke all on public.name_keys, public.patient_names from anon, authenticated;
grant select, insert, update, delete on public.name_keys, public.patient_names to authenticated;

-- Al reasignar un paciente, el tratante anterior deja de tener su nombre guardado.
create function private.forget_name_on_reassign() returns trigger
  language plpgsql security definer set search_path = ''
as $$
begin
  delete from public.patient_names where patient_id = new.id and user_id = old.owner_id;
  return new;
end
$$;
revoke execute on function private.forget_name_on_reassign() from public, anon, authenticated;

create trigger patients_forget_name after update of owner_id on public.patients
  for each row when (old.owner_id is distinct from new.owner_id)
  execute function private.forget_name_on_reassign();
