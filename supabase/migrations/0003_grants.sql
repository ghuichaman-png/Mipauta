-- Permisos explícitos (no depender de los privilegios por defecto del proyecto Supabase).
-- anon (sin sesión) no accede a nada; authenticated accede, y RLS decide qué filas.

revoke all on all tables in schema public from anon;
revoke execute on all functions in schema public from anon, public;

grant usage on schema public to authenticated;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant execute on all functions in schema public to authenticated;
