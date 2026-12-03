-- RLS. Todo se deniega salvo lo que habilita una política.
-- Dispositivo del paciente: se resuelve en Fase 3 (Edge Function), no aquí.
-- audit_log: sin políticas (solo service role); completions: sin delete (se conserva historial).

alter table public.team_members enable row level security;
alter table public.patients enable row level security;
alter table public.device_links enable row level security;
alter table public.exercises enable row level security;
alter table public.plans enable row level security;
alter table public.plan_items enable row level security;
alter table public.completions enable row level security;
alter table public.audit_log enable row level security;

-- Visibilidad / escritura de un paciente según rol (jefatura: solo lectura).
create function public.can_read_patient(pid uuid) returns boolean
  language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.patients p
    where p.id = pid
      and (
        public.is_role(array['coordinador', 'jefatura', 'admin']::public.team_role[])
        or (p.owner_id = auth.uid() and public.is_role(array['kinesiologo']::public.team_role[]))
      )
  )
$$;

create function public.can_write_patient(pid uuid) returns boolean
  language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.patients p
    where p.id = pid
      and (
        public.is_role(array['coordinador', 'admin']::public.team_role[])
        or (p.owner_id = auth.uid() and public.is_role(array['kinesiologo']::public.team_role[]))
      )
  )
$$;

-- team_members
create policy team_members_select on public.team_members for select to authenticated
  using (user_id = auth.uid() or public.is_role(array['coordinador', 'jefatura', 'admin']::public.team_role[]));
create policy team_members_admin_insert on public.team_members for insert to authenticated
  with check (public.is_role(array['admin']::public.team_role[]));
create policy team_members_admin_update on public.team_members for update to authenticated
  using (public.is_role(array['admin']::public.team_role[]))
  with check (public.is_role(array['admin']::public.team_role[]));
create policy team_members_admin_delete on public.team_members for delete to authenticated
  using (public.is_role(array['admin']::public.team_role[]));

-- patients (sin delete: se usa active = false)
create policy patients_select on public.patients for select to authenticated
  using (
    public.is_role(array['coordinador', 'jefatura', 'admin']::public.team_role[])
    or (owner_id = auth.uid() and public.is_role(array['kinesiologo']::public.team_role[]))
  );
create policy patients_insert on public.patients for insert to authenticated
  with check (
    public.is_role(array['coordinador', 'admin']::public.team_role[])
    or (owner_id = auth.uid() and public.is_role(array['kinesiologo']::public.team_role[]))
  );
create policy patients_update on public.patients for update to authenticated
  using (
    public.is_role(array['coordinador', 'admin']::public.team_role[])
    or (owner_id = auth.uid() and public.is_role(array['kinesiologo']::public.team_role[]))
  )
  with check (
    public.is_role(array['coordinador', 'admin']::public.team_role[])
    or (owner_id = auth.uid() and public.is_role(array['kinesiologo']::public.team_role[]))
  );

-- device_links: dueño del paciente / coordinador / admin (jefatura no)
create policy device_links_all on public.device_links for all to authenticated
  using (public.can_write_patient(patient_id))
  with check (public.can_write_patient(patient_id));

-- exercises
create policy exercises_select on public.exercises for select to authenticated
  using (public.is_role(array['kinesiologo', 'coordinador', 'jefatura', 'admin']::public.team_role[]));
create policy exercises_insert on public.exercises for insert to authenticated
  with check (public.is_role(array['kinesiologo', 'coordinador', 'admin']::public.team_role[]));
create policy exercises_update on public.exercises for update to authenticated
  using (public.is_role(array['kinesiologo', 'coordinador', 'admin']::public.team_role[]))
  with check (public.is_role(array['kinesiologo', 'coordinador', 'admin']::public.team_role[]));

-- plans
create policy plans_select on public.plans for select to authenticated
  using (public.can_read_patient(patient_id));
create policy plans_insert on public.plans for insert to authenticated
  with check (public.can_write_patient(patient_id));
create policy plans_update on public.plans for update to authenticated
  using (public.can_write_patient(patient_id))
  with check (public.can_write_patient(patient_id));
create policy plans_delete on public.plans for delete to authenticated
  using (public.can_write_patient(patient_id));

-- plan_items
create policy plan_items_select on public.plan_items for select to authenticated
  using (exists (select 1 from public.plans pl where pl.id = plan_id and public.can_read_patient(pl.patient_id)));
create policy plan_items_insert on public.plan_items for insert to authenticated
  with check (exists (select 1 from public.plans pl where pl.id = plan_id and public.can_write_patient(pl.patient_id)));
create policy plan_items_update on public.plan_items for update to authenticated
  using (exists (select 1 from public.plans pl where pl.id = plan_id and public.can_write_patient(pl.patient_id)))
  with check (exists (select 1 from public.plans pl where pl.id = plan_id and public.can_write_patient(pl.patient_id)));
create policy plan_items_delete on public.plan_items for delete to authenticated
  using (exists (select 1 from public.plans pl where pl.id = plan_id and public.can_write_patient(pl.patient_id)));

-- completions (sin delete)
create policy completions_select on public.completions for select to authenticated
  using (exists (
    select 1 from public.plan_items pi join public.plans pl on pl.id = pi.plan_id
    where pi.id = plan_item_id and public.can_read_patient(pl.patient_id)
  ));
create policy completions_insert on public.completions for insert to authenticated
  with check (exists (
    select 1 from public.plan_items pi join public.plans pl on pl.id = pi.plan_id
    where pi.id = plan_item_id and public.can_write_patient(pl.patient_id)
  ));
create policy completions_update on public.completions for update to authenticated
  using (exists (
    select 1 from public.plan_items pi join public.plans pl on pl.id = pi.plan_id
    where pi.id = plan_item_id and public.can_write_patient(pl.patient_id)
  ))
  with check (exists (
    select 1 from public.plan_items pi join public.plans pl on pl.id = pi.plan_id
    where pi.id = plan_item_id and public.can_write_patient(pl.patient_id)
  ));
