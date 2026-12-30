-- Datos de ejemplo SOLO para Supabase local (`npx supabase start` / `npx supabase db reset`).
-- Todo es ficticio: no hay pacientes reales ni datos identificatorios.
--
-- Cuentas de prueba del equipo (solo existen en tu computador):
--   admin@mipauta.test  /  mipauta-local   → rol admin
--   kine@mipauta.test   /  mipauta-local   → rol kinesiólogo
--
-- Las fechas son relativas a "hoy" (hora de Chile), así que el panel siempre muestra
-- actividad reciente, alertas y adherencia variada después de cada `db reset`.

-- ── Equipo ────────────────────────────────────────────────────────────────────
insert into auth.users (
  instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, recovery_token, email_change, email_change_token_new
) values
  ('00000000-0000-0000-0000-000000000000', '11111111-1111-4111-8111-111111111111', 'authenticated', 'authenticated',
   'admin@mipauta.test', crypt('mipauta-local', gen_salt('bf')), now(),
   '{"provider":"email","providers":["email"]}', '{}', now(), now(), '', '', '', ''),
  ('00000000-0000-0000-0000-000000000000', '22222222-2222-4222-8222-222222222222', 'authenticated', 'authenticated',
   'kine@mipauta.test', crypt('mipauta-local', gen_salt('bf')), now(),
   '{"provider":"email","providers":["email"]}', '{}', now(), now(), '', '', '', '');

insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
select gen_random_uuid(), u.id, u.id::text,
       jsonb_build_object('sub', u.id::text, 'email', u.email, 'email_verified', true),
       'email', now(), now(), now()
from auth.users u
where u.email in ('admin@mipauta.test', 'kine@mipauta.test');

insert into public.team_members (user_id, display_name, role, active) values
  ('11111111-1111-4111-8111-111111111111', 'Admin Local', 'admin', true),
  ('22222222-2222-4222-8222-222222222222', 'Kine Demo', 'kinesiologo', true);

-- ── Biblioteca ────────────────────────────────────────────────────────────────
insert into public.exercises
  (id, title, description, body_region, media_type, media_url, phase_label,
   default_sets, default_reps, hold_seconds, execution_hint, instructions, created_by)
values
  ('e0000000-0000-4000-8000-000000000001', 'Sentadilla en pared', 'Espalda apoyada, bajar hasta 60–90° de rodilla.',
   'Rodilla', 'image', null, 'Fase 2', 3, 10, 5, 'Rodillas alineadas con el pie',
   array['Apoya la espalda en la pared', 'Baja lento hasta donde no duela', 'Mantén y sube'], '22222222-2222-4222-8222-222222222222'),
  ('e0000000-0000-4000-8000-000000000002', 'Elevación de pierna recta', 'Cuádriceps activo, pierna estirada.',
   'Rodilla', 'image', null, 'Fase 1', 3, 12, 3, 'Aprieta el muslo antes de subir',
   array['Acostado boca arriba', 'Sube la pierna recta a 45°', 'Baja lento'], '22222222-2222-4222-8222-222222222222'),
  ('e0000000-0000-4000-8000-000000000003', 'Puente glúteo', null,
   'Cadera', 'image', null, 'Fase 1', 3, 12, 3, 'Sube sin arquear la espalda',
   array['Rodillas flectadas', 'Sube la cadera', 'Mantén arriba'], '22222222-2222-4222-8222-222222222222'),
  ('e0000000-0000-4000-8000-000000000004', 'Equilibrio en un pie', null,
   'Tobillo', 'image', null, 'Fase 2', 3, null, 30, 'Mirada al frente',
   array['Cerca de una pared', 'Levanta un pie', 'Mantén el equilibrio'], '22222222-2222-4222-8222-222222222222'),
  ('e0000000-0000-4000-8000-000000000005', 'Abducción de hombro con banda', null,
   'Hombro', 'image', null, 'Fase 2', 3, 10, null, 'Hombros abajo, lejos de las orejas',
   array['Toma la banda', 'Sube el brazo hacia el lado', 'Baja controlado'], '22222222-2222-4222-8222-222222222222'),
  ('e0000000-0000-4000-8000-000000000006', 'Perro de muestra', null,
   'Lumbar', 'image', null, 'Fase 1', 3, 8, 5, 'Abdomen firme',
   array['En cuatro apoyos', 'Estira brazo y pierna contrarios', 'Vuelve lento'], '22222222-2222-4222-8222-222222222222'),
  ('e0000000-0000-4000-8000-000000000007', 'Curl de bíceps', null,
   'Codo', 'image', null, 'Fase 2', 3, 12, null, null,
   array['Codo pegado al cuerpo', 'Sube lento', 'Baja en 3 segundos'], '11111111-1111-4111-8111-111111111111'),
  ('e0000000-0000-4000-8000-000000000008', 'Inclinación cervical lateral', null,
   'Cervical', 'image', null, 'Fase 1', 2, null, 20, 'Sin dolor, solo tirantez',
   array['Sentado y erguido', 'Lleva la oreja al hombro', 'Mantén'], '11111111-1111-4111-8111-111111111111');

-- Mismo criterio que la migración 0009 para los isométricos.
update public.exercises set dose_type = 'sostener' where default_reps is null and hold_seconds is not null;

-- ── Pacientes, pautas y registros ─────────────────────────────────────────────
do $$
declare
  today date := (now() at time zone 'America/Santiago')::date;
  -- código, condición, dueño, ejercicios, adherencia (0–1), dolor base, días sin registrar al final, pico de dolor
  pats constant jsonb := '[
    {"code":"TRX-0142","cond":"Rodilla – post LCA","owner":"22222222-2222-4222-8222-222222222222","ex":[1,2,3,4],"adh":0.85,"pain":3,"gap":0,"peak":false},
    {"code":"TRX-0157","cond":"Rodilla – condromalacia","owner":"22222222-2222-4222-8222-222222222222","ex":[1,2,3],"adh":0.55,"pain":5,"gap":0,"peak":true},
    {"code":"TRX-0163","cond":"Tobillo – esguince grado II","owner":"22222222-2222-4222-8222-222222222222","ex":[4,3],"adh":0.9,"pain":2,"gap":4,"peak":false},
    {"code":"TRX-0171","cond":"Hombro – tendinopatía manguito","owner":"22222222-2222-4222-8222-222222222222","ex":[5,7],"adh":0.7,"pain":4,"gap":0,"peak":false},
    {"code":"TRX-0178","cond":"Lumbar – lumbago mecánico","owner":"11111111-1111-4111-8111-111111111111","ex":[6,3],"adh":0.35,"pain":6,"gap":0,"peak":false},
    {"code":"TRX-0184","cond":"Cervical – cervicalgia","owner":"11111111-1111-4111-8111-111111111111","ex":[8],"adh":0.95,"pain":2,"gap":0,"peak":false}
  ]';
  p jsonb;
  pid uuid;
  plid uuid;
  item record;
  d date;
  n int;
  h double precision;
  pain int;
  last_day date;
begin
  for p in select * from jsonb_array_elements(pats) loop
    insert into public.patients (code, condition_label, owner_id)
    values (p->>'code', p->>'cond', (p->>'owner')::uuid)
    returning id into pid;

    insert into public.plans (patient_id, start_date, end_date)
    values (pid, today - 27, today + 35)
    returning id into plid;

    n := 0;
    for item in
      select e.id, e.default_sets, e.default_reps, e.hold_seconds, x.ord
      from jsonb_array_elements_text(p->'ex') with ordinality as x(num, ord)
      join public.exercises e on e.id = ('e0000000-0000-4000-8000-00000000000' || x.num)::uuid
    loop
      insert into public.plan_items (plan_id, exercise_id, sets, reps, hold_seconds, schedule, position, notes)
      values (plid, item.id, item.default_sets, item.default_reps, item.hold_seconds,
              '{"kind":"weekdays","days":[1,2,3,4,5,6]}', item.ord - 1,
              case when item.ord = 1 then 'Sube lento y aguanta arriba' end);
    end loop;

    -- Registros: lunes a sábado, desde el inicio de la pauta hasta (hoy - gap).
    last_day := today - (p->>'gap')::int;
    for d in select generate_series(today - 27, last_day, interval '1 day')::date loop
      continue when extract(dow from d) = 0;
      for item in select pi.id from public.plan_items pi where pi.plan_id = plid loop
        -- pseudoaleatorio estable por paciente/ítem/día
        h := ('x' || substr(md5(pid::text || item.id::text || d::text), 1, 8))::bit(32)::int::bigint % 1000 / 1000.0;
        h := abs(h);
        n := n + 1;
        if d = today and h > 0.5 then continue; end if; -- hoy: algunos aún pendientes
        if h < (p->>'adh')::numeric then
          pain := greatest(0, least(10, (p->>'pain')::int + (floor(h * 10)::int % 3) - 1 - ((today - d) < 10)::int));
          if (p->>'peak')::boolean and d >= today - 1 then pain := 8; end if;
          insert into public.completions (plan_item_id, session_date, status, pain, difficulty, sensations, created_at, updated_at)
          values (item.id, d, 'hecho', pain, 1 + floor(h * 5)::int % 5,
                  case when pain >= 6 then array['molestia_articular'] when pain <= 2 then array['sin_dolor'] else array['tirantez_leve'] end,
                  d + time '19:30', d + time '19:30');
        elsif h < (p->>'adh')::numeric + 0.08 then
          insert into public.completions (plan_item_id, session_date, status, pain, note, created_at, updated_at)
          values (item.id, d, 'no_pude', null, 'Mucho trabajo hoy', d + time '21:00', d + time '21:00');
        end if;
      end loop;
    end loop;
  end loop;

  -- Paciente sin pauta (estado vacío en la ficha).
  insert into public.patients (code, condition_label, owner_id)
  values ('TRX-0190', 'Muñeca – post fractura radio distal', '22222222-2222-4222-8222-222222222222');

  -- La secuencia de códigos sigue después de los de ejemplo.
  perform setval('public.patient_code_seq', 190);
end $$;
