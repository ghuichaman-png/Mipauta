-- Fase 4: revisión de alertas clínicas (dolor alto / sin registro).
-- Solo kinesiólogo (sus pacientes), coordinador y admin leen y marcan; jefatura no.
-- Sin update/delete: la revisión es un hecho que se conserva.

create table public.alert_reviews (
  id uuid primary key default gen_random_uuid(),
  patient_id uuid not null references public.patients (id),
  alert_key text not null,
  reviewed_by uuid not null references public.team_members (user_id),
  reviewed_at timestamptz not null default now(),
  unique (alert_key)
);
create index alert_reviews_patient_idx on public.alert_reviews (patient_id);

alter table public.alert_reviews enable row level security;

create policy alert_reviews_select on public.alert_reviews for select to authenticated
  using (
    private.can_read_patient(patient_id)
    and private.is_role(array['kinesiologo', 'coordinador', 'admin']::public.team_role[])
  );
create policy alert_reviews_insert on public.alert_reviews for insert to authenticated
  with check (private.can_write_patient(patient_id) and reviewed_by = auth.uid());

-- Grants como 0003: anon nada; authenticated solo select e insert.
revoke all on public.alert_reviews from anon;
revoke all on public.alert_reviews from authenticated;
grant select, insert on public.alert_reviews to authenticated;
