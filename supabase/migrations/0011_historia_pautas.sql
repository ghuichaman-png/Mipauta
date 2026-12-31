-- Historia de las pautas: un cambio en la pauta vale desde una fecha y no reescribe lo ya registrado.
-- Cada ítem vale entre active_from y active_until (null = desde el inicio / hasta el fin de su pauta).
-- Cambiar días o dosis de un ítem con historia crea una versión nueva (replaces_id apunta a la anterior)
-- y cierra la anterior; quitar un ítem con registros lo termina en vez de borrarlo.

alter table public.plan_items
  add column active_from date,
  add column active_until date,
  add column replaces_id uuid references public.plan_items (id),
  add constraint plan_items_active_range check (active_from is null or active_until is null or active_until >= active_from);

create index plan_items_replaces_idx on public.plan_items (replaces_id);

-- El celular del paciente solo registra un ítem dentro de su vigencia (además de la ventana y la pauta).
drop policy completions_insert_device on public.completions;
drop policy completions_update_device on public.completions;

create policy completions_insert_device on public.completions for insert to authenticated
  with check (exists (
    select 1 from public.plan_items pi join public.plans pl on pl.id = pi.plan_id
    where pi.id = plan_item_id
      and pl.patient_id = private.my_patient_id()
      and session_date between private.today_cl() - 7 and private.today_cl()
      and session_date between pl.start_date and pl.end_date
      and (pi.active_from is null or session_date >= pi.active_from)
      and (pi.active_until is null or session_date <= pi.active_until)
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
      and (pi.active_from is null or session_date >= pi.active_from)
      and (pi.active_until is null or session_date <= pi.active_until)
  ));
