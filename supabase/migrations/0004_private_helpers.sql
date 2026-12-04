-- Las funciones de permisos no deben quedar expuestas como RPC en la API (/rest/v1/rpc/...).
-- Se mueven a un esquema "private" que la Data API no publica; las políticas RLS siguen
-- funcionando porque referencian las funciones por OID, no por nombre.

create schema if not exists private;
revoke all on schema private from public, anon;
grant usage on schema private to authenticated;

alter function public.is_role(public.team_role[]) set schema private;
alter function public.current_role() set schema private;
alter function public.can_read_patient(uuid) set schema private;
alter function public.can_write_patient(uuid) set schema private;

-- Los cuerpos SQL llaman a is_role por nombre: se reescriben apuntando a private.
-- (create or replace conserva el OID, así las políticas no cambian).
create or replace function private.can_read_patient(pid uuid) returns boolean
  language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.patients p
    where p.id = pid
      and (
        private.is_role(array['coordinador', 'jefatura', 'admin']::public.team_role[])
        or (p.owner_id = auth.uid() and private.is_role(array['kinesiologo']::public.team_role[]))
      )
  )
$$;

create or replace function private.can_write_patient(pid uuid) returns boolean
  language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.patients p
    where p.id = pid
      and (
        private.is_role(array['coordinador', 'admin']::public.team_role[])
        or (p.owner_id = auth.uid() and private.is_role(array['kinesiologo']::public.team_role[]))
      )
  )
$$;

revoke execute on all functions in schema private from public, anon;
grant execute on all functions in schema private to authenticated;
