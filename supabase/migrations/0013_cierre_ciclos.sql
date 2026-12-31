-- Cerrar los ciclos: qué se hizo con cada alerta, umbral de dolor por paciente y registro de cambios.

-- 1) Revisión de alertas: qué hizo el tratante y una nota corta (sin nombres).
alter table public.alert_reviews
  add column action text constraint alert_reviews_action_allowed check (action in ('contacto', 'ajuste_pauta', 'control', 'sin_accion')),
  add column note text constraint alert_reviews_note_len check (char_length(note) <= 280);

-- 2) Umbral de dolor por paciente (null = 6). Útil en post operados recientes, donde un dolor moderado es esperable.
alter table public.patients
  add column pain_alert_min smallint constraint patients_pain_alert_min check (pain_alert_min between 3 and 10);

-- 3) Registro de cambios. audit_log existía sin uso: ahora lo escriben triggers (no las acciones del panel),
--    así ningún camino de escritura se lo salta. Lo leen quienes pueden ver al paciente (sin jefatura).
alter table public.audit_log
  add column patient_id uuid references public.patients (id) on delete cascade,
  add column detail jsonb;
create index audit_log_patient_idx on public.audit_log (patient_id, at desc);

create policy audit_log_select on public.audit_log for select to authenticated
  using (
    patient_id is not null
    and private.can_read_patient(patient_id)
    and private.is_role(array['kinesiologo', 'coordinador', 'admin']::public.team_role[])
  );
revoke all on public.audit_log from anon;
revoke all on public.audit_log from authenticated;
grant select on public.audit_log to authenticated;

-- Escribe una fila; guarda el nombre de quien actuó (un kinesiólogo no puede leer los nombres del resto del equipo).
create function private.audit(p_patient uuid, p_action text, p_entity text, p_entity_id uuid, p_detail jsonb) returns void
  language sql security definer set search_path = ''
as $$
  insert into public.audit_log (actor_id, action, entity, entity_id, patient_id, detail)
  values (
    auth.uid(), p_action, p_entity, p_entity_id, p_patient,
    coalesce(p_detail, '{}'::jsonb) || jsonb_build_object('actor', (select m.display_name from public.team_members m where m.user_id = auth.uid()))
  )
$$;

create function private.audit_plans() returns trigger
  language plpgsql security definer set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    perform private.audit(new.patient_id, 'pauta_creada', 'plans', new.id, jsonb_build_object('inicio', new.start_date, 'termino', new.end_date));
  elsif tg_op = 'UPDATE' then
    if (new.start_date, new.end_date) is distinct from (old.start_date, old.end_date) then
      perform private.audit(new.patient_id, 'pauta_fechas', 'plans', new.id,
        jsonb_build_object('inicio', new.start_date, 'termino', new.end_date, 'termino_antes', old.end_date));
    end if;
  else
    perform private.audit(old.patient_id, 'pauta_borrada', 'plans', old.id, jsonb_build_object('inicio', old.start_date, 'termino', old.end_date));
  end if;
  return null;
end
$$;
create trigger plans_audit after insert or update or delete on public.plans
  for each row execute function private.audit_plans();

create function private.audit_plan_items() returns trigger
  language plpgsql security definer set search_path = ''
as $$
declare
  r public.plan_items;
  pl public.plans;
  act text;
  det jsonb;
begin
  r := case when tg_op = 'DELETE' then old else new end;
  select * into pl from public.plans where id = r.plan_id;
  if pl.id is null then return null; end if; -- la pauta se borró en cascada: ya quedó "pauta_borrada"
  det := jsonb_build_object(
    'ejercicio', (select e.title from public.exercises e where e.id = r.exercise_id),
    'series', r.sets, 'reps', r.reps, 'segundos', r.duration_seconds, 'sostener', r.hold_seconds
  );
  if tg_op = 'INSERT' then
    if new.replaces_id is not null then
      act := 'ejercicio_cambiado';
      det := det || jsonb_build_object('desde', new.active_from, 'antes', (
        select jsonb_build_object('series', o.sets, 'reps', o.reps, 'segundos', o.duration_seconds, 'sostener', o.hold_seconds)
        from public.plan_items o where o.id = new.replaces_id));
    else
      -- Los ejercicios con que nace una pauta ya quedan dichos en "pauta_creada".
      if exists (
        select 1 from public.audit_log a
        where a.entity_id = pl.id and a.action = 'pauta_creada' and a.at > now() - interval '2 minutes'
      ) then return null; end if;
      act := 'ejercicio_agregado';
    end if;
  elsif tg_op = 'UPDATE' then
    if new.active_until is distinct from old.active_until and new.active_until is not null then
      -- Cerrar la versión anterior de un cambio ya queda dicho en "ejercicio_cambiado".
      if exists (select 1 from public.plan_items x where x.replaces_id = new.id) then return null; end if;
      act := 'ejercicio_terminado';
      det := det || jsonb_build_object('hasta', new.active_until);
    elsif (new.sets, new.reps, new.duration_seconds, new.hold_seconds, new.schedule, new.notes)
          is distinct from (old.sets, old.reps, old.duration_seconds, old.hold_seconds, old.schedule, old.notes) then
      act := 'ejercicio_editado';
    else
      return null; -- solo cambió el orden
    end if;
  else
    -- Una versión que nunca rigió (empezaba después del término) no es un cambio para el paciente.
    if old.active_from is not null and old.active_from > pl.end_date then return null; end if;
    act := 'ejercicio_quitado';
  end if;
  perform private.audit(pl.patient_id, act, 'plan_items', r.id, det);
  return null;
end
$$;
create trigger plan_items_audit after insert or update or delete on public.plan_items
  for each row execute function private.audit_plan_items();

create function private.audit_patients() returns trigger
  language plpgsql security definer set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    perform private.audit(new.id, 'paciente_creado', 'patients', new.id, jsonb_build_object('codigo', new.code));
    return null;
  end if;
  if new.owner_id is distinct from old.owner_id then
    perform private.audit(new.id, 'reasignado', 'patients', new.id, jsonb_build_object(
      'de', (select m.display_name from public.team_members m where m.user_id = old.owner_id),
      'a', (select m.display_name from public.team_members m where m.user_id = new.owner_id)));
  end if;
  if new.active is distinct from old.active then
    perform private.audit(new.id, case when new.active then 'reactivado' else 'alta' end, 'patients', new.id, null);
  end if;
  if new.pain_alert_min is distinct from old.pain_alert_min then
    perform private.audit(new.id, 'umbral_dolor', 'patients', new.id, jsonb_build_object('eva', coalesce(new.pain_alert_min, 6)));
  end if;
  return null;
end
$$;
create trigger patients_audit after insert or update on public.patients
  for each row execute function private.audit_patients();

create function private.audit_devices() returns trigger
  language plpgsql security definer set search_path = ''
as $$
begin
  perform private.audit(new.patient_id, 'celular_vinculado', 'patient_devices', null, null);
  return null;
end
$$;
create trigger patient_devices_audit after insert on public.patient_devices
  for each row execute function private.audit_devices();

create function private.audit_reviews() returns trigger
  language plpgsql security definer set search_path = ''
as $$
begin
  perform private.audit(new.patient_id, 'alerta_revisada', 'alert_reviews', new.id,
    jsonb_build_object('alerta', split_part(new.alert_key, ':', 1), 'accion', new.action));
  return null;
end
$$;
create trigger alert_reviews_audit after insert on public.alert_reviews
  for each row execute function private.audit_reviews();

revoke execute on all functions in schema private from public, anon;
grant execute on all functions in schema private to authenticated;
