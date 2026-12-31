-- Protocolos del servicio por fase (ej. "Rodilla post LCA": fase 1, 2, 3…) y pautas que parten de una fase.
-- Cualquier miembro del equipo los lee; los crea un kinesiólogo, coordinación o administración;
-- los edita quien lo creó (kinesiólogo) o coordinación/administración. Sin delete de protocolos: active = false.

create table public.protocols (
  id uuid primary key default gen_random_uuid(),
  name text not null constraint protocols_name_len check (char_length(name) between 3 and 80),
  description text constraint protocols_description_len check (char_length(description) <= 500),
  created_by uuid not null references public.team_members (user_id),
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.protocol_phases (
  id uuid primary key default gen_random_uuid(),
  protocol_id uuid not null references public.protocols (id) on delete cascade,
  name text not null constraint protocol_phases_name_len check (char_length(name) between 1 and 60),
  weeks int not null default 4 constraint protocol_phases_weeks check (weeks between 1 and 52),
  position int not null default 0
);
create index protocol_phases_protocol_idx on public.protocol_phases (protocol_id, position);

create table public.protocol_items (
  id uuid primary key default gen_random_uuid(),
  phase_id uuid not null references public.protocol_phases (id) on delete cascade,
  exercise_id uuid not null references public.exercises (id),
  sets int,
  reps int,
  duration_seconds int,
  hold_seconds int,
  schedule jsonb not null,
  notes text constraint protocol_items_notes_len check (char_length(notes) <= 200),
  position int not null default 0
);
create index protocol_items_phase_idx on public.protocol_items (phase_id, position);

-- De qué protocolo y fase salió cada pauta (para reportes por protocolo). La fase puede borrarse; el protocolo no.
alter table public.plans
  add column protocol_id uuid references public.protocols (id),
  add column protocol_phase_id uuid references public.protocol_phases (id) on delete set null;

-- Quién edita un protocolo: coordinación/administración, o el kinesiólogo que lo creó (activo).
create function private.can_edit_protocol(pid uuid) returns boolean
  language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.protocols pr
    where pr.id = pid
      and (
        private.is_role(array['coordinador', 'admin']::public.team_role[])
        or (pr.created_by = auth.uid() and private.is_role(array['kinesiologo']::public.team_role[]))
      )
  )
$$;
revoke execute on function private.can_edit_protocol(uuid) from public, anon;
grant execute on function private.can_edit_protocol(uuid) to authenticated;

alter table public.protocols enable row level security;
alter table public.protocol_phases enable row level security;
alter table public.protocol_items enable row level security;

create policy protocols_select on public.protocols for select to authenticated
  using (private.is_role(array['kinesiologo', 'coordinador', 'jefatura', 'admin']::public.team_role[]));
create policy protocols_insert on public.protocols for insert to authenticated
  with check (created_by = auth.uid() and private.is_role(array['kinesiologo', 'coordinador', 'admin']::public.team_role[]));
create policy protocols_update on public.protocols for update to authenticated
  using (private.can_edit_protocol(id))
  with check (private.can_edit_protocol(id));

create policy protocol_phases_select on public.protocol_phases for select to authenticated
  using (private.is_role(array['kinesiologo', 'coordinador', 'jefatura', 'admin']::public.team_role[]));
create policy protocol_phases_write on public.protocol_phases for all to authenticated
  using (private.can_edit_protocol(protocol_id))
  with check (private.can_edit_protocol(protocol_id));

create policy protocol_items_select on public.protocol_items for select to authenticated
  using (private.is_role(array['kinesiologo', 'coordinador', 'jefatura', 'admin']::public.team_role[]));
create policy protocol_items_write on public.protocol_items for all to authenticated
  using (exists (select 1 from public.protocol_phases ph where ph.id = phase_id and private.can_edit_protocol(ph.protocol_id)))
  with check (exists (select 1 from public.protocol_phases ph where ph.id = phase_id and private.can_edit_protocol(ph.protocol_id)));

-- Grants como 0003: anon nada; authenticated según RLS. Protocolos sin delete.
revoke all on public.protocols, public.protocol_phases, public.protocol_items from anon;
revoke all on public.protocols, public.protocol_phases, public.protocol_items from authenticated;
grant select, insert, update on public.protocols to authenticated;
grant select, insert, update, delete on public.protocol_phases, public.protocol_items to authenticated;
