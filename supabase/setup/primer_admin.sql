-- Ejecutar UNA vez en el SQL Editor de Supabase, después de crear tu usuario
-- en Authentication > Users. Reemplaza el correo y el nombre antes de ejecutar.
insert into public.team_members (user_id, display_name, role, active)
select id, 'Tu nombre', 'admin', true
from auth.users
where email = 'tu-correo@ejemplo.com';

-- Debe devolver 1 fila con role = admin:
select display_name, role, active from public.team_members;
