-- Esquema base. Pacientes: solo código + etiqueta de condición (sin datos personales).

create type public.team_role as enum ('kinesiologo', 'coordinador', 'jefatura', 'admin');

create table public.team_members (
  user_id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null,
  role public.team_role not null,
  active boolean not null default true
);

create table public.patients (
  id uuid primary key default gen_random_uuid(),
  code text not null unique constraint patients_code_format check (code ~ '^TRX-\d{4}$'),
  condition_label text not null,
  owner_id uuid not null references public.team_members (user_id),
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.device_links (
  id uuid primary key default gen_random_uuid(),
  patient_id uuid not null references public.patients (id),
  qr_token_hash text not null,
  pin_hash text not null,
  expires_at timestamptz,
  used_at timestamptz
);

create table public.exercises (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  description text,
  body_region text,
  media_type text not null check (media_type in ('video_upload', 'video_link', 'image')),
  media_url text,
  storage_path text,
  created_by uuid not null references public.team_members (user_id)
);

create table public.plans (
  id uuid primary key default gen_random_uuid(),
  patient_id uuid not null references public.patients (id),
  start_date date not null,
  end_date date not null,
  check (end_date >= start_date)
);

create table public.plan_items (
  id uuid primary key default gen_random_uuid(),
  plan_id uuid not null references public.plans (id) on delete cascade,
  exercise_id uuid not null references public.exercises (id),
  sets int,
  reps int,
  duration_seconds int,
  schedule jsonb not null,
  notes text
);

create table public.completions (
  id uuid primary key default gen_random_uuid(),
  plan_item_id uuid not null references public.plan_items (id),
  session_date date not null,
  status text not null check (status in ('hecho', 'no_pude')),
  pain smallint check (pain between 0 and 10),
  difficulty smallint check (difficulty between 1 and 5),
  note text check (length(note) <= 280),
  created_at timestamptz not null default now(),
  unique (plan_item_id, session_date)
);

create table public.audit_log (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid,
  action text not null,
  entity text not null,
  entity_id uuid,
  at timestamptz not null default now()
);

-- Helpers de rol. security definer + search_path vacío: leen team_members sin pasar por RLS.
-- Solo cuentan miembros activos.
create function public.is_role(roles public.team_role[]) returns boolean
  language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.team_members m
    where m.user_id = auth.uid() and m.active and m.role = any (roles)
  )
$$;

-- "current_role" es palabra reservada de SQL: se invoca siempre calificada (public.current_role()).
create function public.current_role() returns public.team_role
  language sql stable security definer set search_path = ''
as $$
  select m.role from public.team_members m where m.user_id = auth.uid() and m.active
$$;
