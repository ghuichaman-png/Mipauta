import type { PGlite } from '@electric-sql/pglite';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { asUser, createDb } from './harness';

const U = {
  kineA: '00000000-0000-0000-0000-00000000000a',
  kineB: '00000000-0000-0000-0000-00000000000b',
  coord: '00000000-0000-0000-0000-0000000000c0',
  jefe: '00000000-0000-0000-0000-0000000000f0',
  admin: '00000000-0000-0000-0000-0000000000ad',
  ghost: '00000000-0000-0000-0000-0000000000ee', // autenticado, sin fila en team_members
  inactivo: '00000000-0000-0000-0000-0000000000ef', // kine desactivado
};
const P = {
  a: '10000000-0000-0000-0000-00000000000a',
  b: '10000000-0000-0000-0000-00000000000b',
};
const PLAN = { a: '20000000-0000-0000-0000-00000000000a', b: '20000000-0000-0000-0000-00000000000b' };
const ITEM = { a: '30000000-0000-0000-0000-00000000000a', b: '30000000-0000-0000-0000-00000000000b' };
const EX = '40000000-0000-0000-0000-000000000001';

let db: PGlite;

beforeAll(async () => {
  db = await createDb();
  // Seed como superusuario (sin RLS).
  await db.exec(`
    insert into auth.users(id) values
      ('${U.kineA}'),('${U.kineB}'),('${U.coord}'),('${U.jefe}'),('${U.admin}'),('${U.ghost}'),('${U.inactivo}');
    insert into public.team_members(user_id, display_name, role, active) values
      ('${U.kineA}','Kine A','kinesiologo',true),
      ('${U.kineB}','Kine B','kinesiologo',true),
      ('${U.coord}','Coord','coordinador',true),
      ('${U.jefe}','Jefe','jefatura',true),
      ('${U.admin}','Admin','admin',true),
      ('${U.inactivo}','Inactivo','kinesiologo',false);
    insert into public.patients(id, code, condition_label, owner_id) values
      ('${P.a}','TRX-0001','rodilla - post LCA','${U.kineA}'),
      ('${P.b}','TRX-0002','hombro - manguito','${U.kineB}'),
      ('10000000-0000-0000-0000-00000000000c','TRX-0003','cadera','${U.inactivo}');
    insert into public.exercises(id, title, media_type, created_by) values
      ('${EX}','Sentadilla','video_link','${U.admin}');
    insert into public.plans(id, patient_id, start_date, end_date) values
      ('${PLAN.a}','${P.a}','2026-12-07','2026-12-31'),
      ('${PLAN.b}','${P.b}','2026-12-07','2026-12-31');
    insert into public.plan_items(id, plan_id, exercise_id, sets, reps, schedule) values
      ('${ITEM.a}','${PLAN.a}','${EX}',3,10,'{"kind":"weekdays","days":[1,3,5]}'),
      ('${ITEM.b}','${PLAN.b}','${EX}',3,10,'{"kind":"weekdays","days":[1,3,5]}');
    insert into public.completions(plan_item_id, session_date, status) values
      ('${ITEM.a}','2026-12-07','hecho'),
      ('${ITEM.b}','2026-12-07','hecho');
    insert into public.device_links(patient_id, qr_token_hash, pin_hash) values
      ('${P.a}','qa','pa'),('${P.b}','qb','pb');
  `);
});

afterAll(async () => {
  await db.close();
});

const codes = (rows: { code: string }[]) => rows.map((r) => r.code).sort();

describe('patients RLS', () => {
  it('kineA solo ve su paciente', async () => {
    const r = await asUser<{ code: string }>(db, U.kineA, 'select code from patients');
    expect(codes(r.rows)).toEqual(['TRX-0001']);
  });

  it('kineA no puede actualizar paciente de kineB (0 filas)', async () => {
    const r = await asUser(db, U.kineA, `update patients set condition_label = 'x' where id = $1`, [P.b]);
    expect(r.affectedRows).toBe(0);
    const check = await db.query<{ condition_label: string }>(`select condition_label from patients where id = $1`, [P.b]);
    expect(check.rows[0]!.condition_label).toBe('hombro - manguito');
  });

  it('kineA no puede crear paciente a nombre de otro kine', async () => {
    await expect(
      asUser(db, U.kineA, `insert into patients(code, condition_label, owner_id) values ('TRX-0900','x',$1)`, [U.kineB]),
    ).rejects.toThrow();
  });

  it('kineA puede crear su propio paciente', async () => {
    await asUser(db, U.kineA, `insert into patients(code, condition_label, owner_id) values ('TRX-0901','x',$1)`, [U.kineA]);
    await db.exec(`delete from patients where code = 'TRX-0901'`);
  });

  it('coordinador ve ambos pacientes y puede reasignar', async () => {
    const r = await asUser<{ code: string }>(db, U.coord, 'select code from patients');
    expect(codes(r.rows)).toEqual(expect.arrayContaining(['TRX-0001', 'TRX-0002']));
    const up = await asUser(db, U.coord, `update patients set owner_id = $1 where id = $2`, [U.kineB, P.a]);
    expect(up.affectedRows).toBe(1);
    await db.exec(`update patients set owner_id = '${U.kineA}' where id = '${P.a}'`);
  });

  it('jefatura ve todo pero no puede insertar ni actualizar', async () => {
    const r = await asUser<{ code: string }>(db, U.jefe, 'select code from patients');
    expect(codes(r.rows)).toEqual(expect.arrayContaining(['TRX-0001', 'TRX-0002']));
    await expect(
      asUser(db, U.jefe, `insert into patients(code, condition_label, owner_id) values ('TRX-0902','x',$1)`, [U.jefe]),
    ).rejects.toThrow();
    const up = await asUser(db, U.jefe, `update patients set condition_label = 'x'`);
    expect(up.affectedRows).toBe(0);
  });

  it('nadie puede borrar pacientes', async () => {
    for (const u of [U.kineA, U.coord, U.admin]) {
      const r = await asUser(db, u, `delete from patients where id = $1`, [P.a]);
      expect(r.affectedRows).toBe(0);
    }
  });

  it('código inválido viola el check', async () => {
    await expect(
      db.query(`insert into patients(code, condition_label, owner_id) values ('JUAN','x',$1)`, [U.kineA]),
    ).rejects.toThrow(/check|patients_code/i);
  });

  it('código duplicado viola unique', async () => {
    await expect(
      db.query(`insert into patients(code, condition_label, owner_id) values ('TRX-0001','x',$1)`, [U.kineA]),
    ).rejects.toThrow();
  });
});

describe('plans / plan_items / completions RLS', () => {
  it('kineA no ve completions, plans ni plan_items del paciente de kineB', async () => {
    const c = await asUser<{ plan_item_id: string }>(db, U.kineA, 'select plan_item_id from completions');
    expect(c.rows.map((r) => r.plan_item_id)).toEqual([ITEM.a]);
    const p = await asUser<{ id: string }>(db, U.kineA, 'select id from plans');
    expect(p.rows.map((r) => r.id)).toEqual([PLAN.a]);
    const i = await asUser<{ id: string }>(db, U.kineA, 'select id from plan_items');
    expect(i.rows.map((r) => r.id)).toEqual([ITEM.a]);
  });

  it('kineA no puede insertar completion en ítem de kineB', async () => {
    await expect(
      asUser(db, U.kineA, `insert into completions(plan_item_id, session_date, status) values ($1,'2026-12-09','hecho')`, [ITEM.b]),
    ).rejects.toThrow();
  });

  it('kineA puede registrar completion en su ítem', async () => {
    await asUser(db, U.kineA, `insert into completions(plan_item_id, session_date, status) values ($1,'2026-12-09','hecho')`, [ITEM.a]);
    await db.exec(`delete from completions where session_date = '2026-12-09'`);
  });

  it('completion duplicada (mismo ítem y fecha) viola unicidad', async () => {
    await expect(
      db.query(`insert into completions(plan_item_id, session_date, status) values ($1,'2026-12-07','no_pude')`, [ITEM.a]),
    ).rejects.toThrow(/unique|duplicate/i);
  });

  it('constraints de completions: dolor, dificultad y nota', async () => {
    const ins = (cols: string, vals: string) =>
      db.query(`insert into completions(plan_item_id, session_date, status, ${cols}) values ($1,'2026-12-11','hecho',${vals})`, [ITEM.a]);
    await expect(ins('pain', '11')).rejects.toThrow();
    await expect(ins('difficulty', '0')).rejects.toThrow();
    await expect(ins('note', `'${'x'.repeat(281)}'`)).rejects.toThrow();
  });

  it('plan con fin < inicio viola el check', async () => {
    await expect(
      db.query(`insert into plans(patient_id, start_date, end_date) values ($1,'2026-12-10','2026-12-01')`, [P.a]),
    ).rejects.toThrow();
  });

  it('jefatura lee pero no escribe plans, plan_items ni completions', async () => {
    for (const t of ['plans', 'plan_items', 'completions']) {
      const r = await asUser(db, U.jefe, `select * from ${t}`);
      expect(r.rows.length).toBe(2);
    }
    await expect(
      asUser(db, U.jefe, `insert into completions(plan_item_id, session_date, status) values ($1,'2026-12-09','hecho')`, [ITEM.a]),
    ).rejects.toThrow();
    const u1 = await asUser(db, U.jefe, `update completions set status = 'no_pude'`);
    expect(u1.affectedRows).toBe(0);
    const u2 = await asUser(db, U.jefe, `update plan_items set sets = 99`);
    expect(u2.affectedRows).toBe(0);
    const u3 = await asUser(db, U.jefe, `update plans set end_date = '2027-01-01'`);
    expect(u3.affectedRows).toBe(0);
  });
});

describe('exercises RLS', () => {
  it('cualquier miembro activo lee; jefatura no escribe; kine sí', async () => {
    for (const u of [U.kineA, U.coord, U.jefe, U.admin]) {
      const r = await asUser(db, u, 'select id from exercises');
      expect(r.rows.length).toBe(1);
    }
    await expect(
      asUser(db, U.jefe, `insert into exercises(title, media_type, created_by) values ('x','image',$1)`, [U.jefe]),
    ).rejects.toThrow();
    await asUser(db, U.kineA, `insert into exercises(title, media_type, created_by) values ('Puente','image',$1)`, [U.kineA]);
    await db.exec(`delete from exercises where title = 'Puente'`);
  });

  it('media_type inválido viola el check', async () => {
    await expect(
      db.query(`insert into exercises(title, media_type, created_by) values ('x','gif',$1)`, [U.admin]),
    ).rejects.toThrow();
  });
});

describe('team_members y device_links RLS', () => {
  it('kine solo ve su propia fila; coordinador/jefatura/admin ven todas', async () => {
    const k = await asUser(db, U.kineA, 'select user_id from team_members');
    expect(k.rows.length).toBe(1);
    for (const u of [U.coord, U.jefe, U.admin]) {
      const r = await asUser(db, u, 'select user_id from team_members');
      expect(r.rows.length).toBe(6);
    }
  });

  it('solo admin escribe en team_members', async () => {
    const own = await asUser(db, U.kineA, `update team_members set role = 'admin' where user_id = $1`, [U.kineA]);
    expect(own.affectedRows).toBe(0);
    const c = await asUser(db, U.coord, `update team_members set active = false`);
    expect(c.affectedRows).toBe(0);
    await expect(
      asUser(db, U.kineA, `insert into team_members(user_id, display_name, role) values ($1,'x','admin')`, [U.ghost]),
    ).rejects.toThrow();
    const a = await asUser(db, U.admin, `update team_members set display_name = 'Admin' where user_id = $1`, [U.admin]);
    expect(a.affectedRows).toBe(1);
  });

  it('device_links: dueño/coordinador/admin sí; otro kine y jefatura no', async () => {
    expect((await asUser(db, U.kineA, 'select id from device_links')).rows.length).toBe(1);
    expect((await asUser(db, U.coord, 'select id from device_links')).rows.length).toBe(2);
    expect((await asUser(db, U.admin, 'select id from device_links')).rows.length).toBe(2);
    expect((await asUser(db, U.jefe, 'select id from device_links')).rows.length).toBe(0);
  });
});

describe('usuarios sin acceso', () => {
  const tables = ['team_members', 'patients', 'device_links', 'exercises', 'plans', 'plan_items', 'completions', 'audit_log'];

  it('autenticado sin fila en team_members ve 0 filas en todas las tablas', async () => {
    for (const t of tables) {
      const r = await asUser(db, U.ghost, `select * from ${t}`);
      expect(r.rows, t).toEqual([]);
    }
  });

  it('miembro desactivado solo ve su propia fila (para poder mandarlo a sin-acceso)', async () => {
    for (const t of tables.filter((t) => t !== 'team_members')) {
      const r = await asUser(db, U.inactivo, `select * from ${t}`);
      expect(r.rows, t).toEqual([]);
    }
    const own = await asUser<{ active: boolean }>(db, U.inactivo, 'select active from team_members');
    expect(own.rows).toEqual([{ active: false }]);
  });

  it('sesión sin sub no ve nada ni escribe', async () => {
    for (const t of tables) {
      const r = await asUser(db, null, `select * from ${t}`);
      expect(r.rows, t).toEqual([]);
    }
    await expect(
      asUser(db, U.ghost, `insert into patients(code, condition_label, owner_id) values ('TRX-0903','x',$1)`, [U.ghost]),
    ).rejects.toThrow();
  });
});

describe('rol anon (sin sesión, clave pública)', () => {
  it('no puede leer ni escribir ninguna tabla', async () => {
    const tables = ['team_members', 'patients', 'device_links', 'exercises', 'plans', 'plan_items', 'completions', 'audit_log'];
    for (const t of tables) {
      await db.exec('set role anon');
      try {
        await expect(db.query(`select * from ${t}`), t).rejects.toThrow(/permission denied/);
      } finally {
        await db.exec('reset role');
      }
    }
  });
});

describe('Fase 2: ejercicios, código de paciente y device_links', () => {
  const EX2 = '40000000-0000-0000-0000-000000000002';

  it('kine no edita ejercicio creado por otro kine; coordinador sí', async () => {
    await asUser(db, U.kineA, `insert into exercises(id, title, media_type, created_by) values ($1,'De A','image',$2)`, [EX2, U.kineA]);
    const other = await asUser(db, U.kineB, `update exercises set title = 'x' where id = $1`, [EX2]);
    expect(other.affectedRows).toBe(0);
    const own = await asUser(db, U.kineA, `update exercises set title = 'De A v2' where id = $1`, [EX2]);
    expect(own.affectedRows).toBe(1);
    const coord = await asUser(db, U.coord, `update exercises set title = 'x' where id = $1`, [EX2]);
    expect(coord.affectedRows).toBe(1);
    const admin = await asUser(db, U.admin, `update exercises set title = 'y' where id = $1`, [EX2]);
    expect(admin.affectedRows).toBe(1);
    const jefe = await asUser(db, U.jefe, `update exercises set title = 'z' where id = $1`, [EX2]);
    expect(jefe.affectedRows).toBe(0);
    await db.exec(`delete from exercises where id = '${EX2}'`);
  });

  it('kine desactivado no edita ni sus propios ejercicios', async () => {
    await db.exec(`insert into exercises(id, title, media_type, created_by) values ('${EX2}','Del inactivo','image','${U.inactivo}')`);
    const r = await asUser(db, U.inactivo, `update exercises set title = 'x' where id = $1`, [EX2]);
    expect(r.affectedRows).toBe(0);
    await db.exec(`delete from exercises where id = '${EX2}'`);
  });

  it('código de paciente automático: TRX-0001, TRX-0002 (BD limpia)', async () => {
    const fresh = await createDb();
    try {
      await fresh.exec(`
        insert into auth.users(id) values ('${U.kineA}'),('${U.kineB}');
        insert into public.team_members(user_id, display_name, role) values
          ('${U.kineA}','A','kinesiologo'),('${U.kineB}','B','kinesiologo');
      `);
      const a = await asUser<{ code: string }>(fresh, U.kineA, `insert into patients(condition_label, owner_id) values ('rodilla',$1) returning code`, [U.kineA]);
      const b = await asUser<{ code: string }>(fresh, U.kineB, `insert into patients(condition_label, owner_id) values ('hombro',$1) returning code`, [U.kineB]);
      expect(a.rows[0]!.code).toBe('TRX-0001');
      expect(b.rows[0]!.code).toBe('TRX-0002');
      expect(a.rows[0]!.code).toMatch(/^TRX-\d{4}$/);
    } finally {
      await fresh.close();
    }
  });

  it('device_links: dueño revoca; otro kine no; jefatura no ve; pin_hash nulo permitido', async () => {
    const ins = await asUser(db, U.kineA, `insert into device_links(patient_id, qr_token_hash, pin_hash, created_by) values ($1,'qn',null,$2)`, [P.a, U.kineA]);
    expect(ins.affectedRows).toBe(1);
    const own = await asUser(db, U.kineA, `update device_links set revoked_at = now() where patient_id = $1 and used_at is null and revoked_at is null`, [P.a]);
    expect(own.affectedRows).toBe(2);
    const other = await asUser(db, U.kineB, `update device_links set revoked_at = now() where patient_id = $1`, [P.a]);
    expect(other.affectedRows).toBe(0);
    expect((await asUser(db, U.jefe, 'select id from device_links')).rows).toEqual([]);
    await db.exec(`delete from device_links where qr_token_hash = 'qn'; update device_links set revoked_at = null`);
  });
});

describe('Fase 3: dispositivos de paciente', () => {
  const D = { one: '00000000-0000-0000-0000-0000000000d1', two: '00000000-0000-0000-0000-0000000000d2' };
  const EX_OTHER = '40000000-0000-0000-0000-0000000000f1';
  const ITEM_B = '30000000-0000-0000-0000-0000000000b2';
  let fdb: PGlite;

  beforeAll(async () => {
    fdb = await createDb();
    await fdb.exec(`
      insert into auth.users(id) values ('${U.kineA}'),('${U.kineB}'),('${D.one}'),('${D.two}');
      insert into public.team_members(user_id, display_name, role) values
        ('${U.kineA}','Kine A','kinesiologo'),('${U.kineB}','Kine B','kinesiologo');
      insert into public.patients(id, code, condition_label, owner_id) values
        ('${P.a}','TRX-0001','rodilla - post LCA','${U.kineA}'),
        ('${P.b}','TRX-0002','hombro - manguito','${U.kineB}');
      insert into public.exercises(id, title, media_type, created_by) values
        ('${EX}','Sentadilla','video_link','${U.kineA}'),
        ('${EX_OTHER}','Remo','video_link','${U.kineB}'),
        ('40000000-0000-0000-0000-0000000000f2','Fuera de pauta','video_link','${U.kineA}');
      insert into public.plans(id, patient_id, start_date, end_date) values
        ('${PLAN.a}','${P.a}','2026-12-01','2026-12-31'),
        ('${PLAN.b}','${P.b}','2026-12-01','2026-12-31');
      insert into public.plan_items(id, plan_id, exercise_id, sets, reps, schedule) values
        ('${ITEM.a}','${PLAN.a}','${EX}',3,10,'{"kind":"weekdays","days":[1,3,5]}'),
        ('${ITEM_B}','${PLAN.b}','${EX_OTHER}',3,10,'{"kind":"weekdays","days":[1,3,5]}');
      insert into public.patient_devices(user_id, patient_id) values ('${D.one}','${P.a}'),('${D.two}','${P.b}');
      insert into public.completions(plan_item_id, session_date, status) values ('${ITEM_B}','2026-12-10','hecho');
      -- "hoy" fijo para los tests de ventana
      create or replace function private.today_cl() returns date language sql stable set search_path = ''
        as $$ select '2026-12-10'::date $$;
    `);
  });

  afterAll(async () => {
    await fdb.close();
  });

  const count = async (user: string, table: string) =>
    (await asUser<{ n: number }>(fdb, user, `select count(*)::int as n from ${table}`)).rows[0]!.n;

  it('D1 ve su paciente, pauta, ítem y ejercicio; 0 filas de P2', async () => {
    expect((await asUser<{ code: string }>(fdb, D.one, 'select code from patients')).rows).toEqual([{ code: 'TRX-0001' }]);
    expect((await asUser<{ id: string }>(fdb, D.one, 'select id from plans')).rows).toEqual([{ id: PLAN.a }]);
    expect((await asUser<{ id: string }>(fdb, D.one, 'select id from plan_items')).rows).toEqual([{ id: ITEM.a }]);
    expect((await asUser<{ id: string }>(fdb, D.one, 'select id from exercises')).rows).toEqual([{ id: EX }]);
    expect(await count(D.one, 'completions')).toBe(0);
  });

  it('D1 no ve ejercicios de la biblioteca fuera de su pauta', async () => {
    const r = await asUser<{ title: string }>(fdb, D.one, 'select title from exercises');
    expect(r.rows.map((x) => x.title)).toEqual(['Sentadilla']);
  });

  it('D1 registra hoy; fecha futura, fuera de ventana y de otro paciente se rechazan', async () => {
    const ins = (item: string, date: string) =>
      asUser(fdb, D.one, `insert into completions(plan_item_id, session_date, status, pain) values ($1,$2,'hecho',3)`, [item, date]);
    expect((await ins(ITEM.a, '2026-12-10')).affectedRows).toBe(1);
    await expect(ins(ITEM.a, '2026-12-11')).rejects.toThrow();
    await expect(ins(ITEM.a, '2026-12-01')).rejects.toThrow(); // hoy-9: fuera de la ventana de 7 días
    await expect(ins(ITEM_B, '2026-12-09')).rejects.toThrow();
    expect((await ins(ITEM.a, '2026-12-03')).affectedRows).toBe(1); // hoy-7: límite inclusivo
  });

  it('D1 no puede mover un registro a una fecha futura (update)', async () => {
    await expect(
      asUser(fdb, D.one, `update completions set session_date = '2026-12-20' where plan_item_id = $1 and session_date = '2026-12-10'`, [ITEM.a]),
    ).rejects.toThrow();
    const ok = await asUser(fdb, D.one, `update completions set pain = 5, sensations = '{tirantez_leve}' where plan_item_id = $1 and session_date = '2026-12-10'`, [ITEM.a]);
    expect(ok.affectedRows).toBe(1);
  });

  it('mismo ítem y fecha dos veces viola unique (la app usa upsert)', async () => {
    await expect(
      asUser(fdb, D.one, `insert into completions(plan_item_id, session_date, status) values ($1,'2026-12-10','hecho')`, [ITEM.a]),
    ).rejects.toThrow(/unique|duplicate/i);
    const up = await asUser(
      fdb,
      D.one,
      `insert into completions(plan_item_id, session_date, status, pain) values ($1,'2026-12-10','hecho',2)
       on conflict (plan_item_id, session_date) do update set pain = excluded.pain`,
      [ITEM.a],
    );
    expect(up.affectedRows).toBe(1);
  });

  it('sensaciones fuera de la lista violan el check', async () => {
    await expect(
      asUser(fdb, D.one, `update completions set sensations = '{inventada}' where plan_item_id = $1`, [ITEM.a]),
    ).rejects.toThrow(/sensations/i);
  });

  it('D1 ve el display_name de kineA y 0 filas de otros team_members', async () => {
    const r = await asUser<{ display_name: string }>(fdb, D.one, 'select display_name from team_members');
    expect(r.rows).toEqual([{ display_name: 'Kine A' }]);
  });

  it('D1 no puede escribir en patient_devices ni en device_links', async () => {
    await expect(asUser(fdb, D.one, `insert into patient_devices(user_id, patient_id) values ($1,$2)`, [U.kineB, P.a])).rejects.toThrow();
    await expect(asUser(fdb, D.one, `update patient_devices set patient_id = $1`, [P.b])).rejects.toThrow();
    await expect(
      asUser(fdb, D.one, `insert into device_links(patient_id, qr_token_hash) values ($1,'x')`, [P.a]),
    ).rejects.toThrow();
    expect((await asUser(fdb, D.one, 'select user_id from patient_devices')).rows).toEqual([{ user_id: D.one }]);
  });

  it('equipo: dueño ve los dispositivos de su paciente; otro kine no', async () => {
    expect((await asUser(fdb, U.kineA, 'select user_id from patient_devices')).rows).toEqual([{ user_id: D.one }]);
    expect((await asUser(fdb, U.kineB, 'select user_id from patient_devices')).rows).toEqual([{ user_id: D.two }]);
  });

  it('el kine no gana acceso extra de dispositivo (sigue viendo solo lo suyo)', async () => {
    expect((await asUser<{ code: string }>(fdb, U.kineA, 'select code from patients')).rows).toEqual([{ code: 'TRX-0001' }]);
  });

  it('dispositivo desactivado: 0 filas en todo (y no registra)', async () => {
    await fdb.exec(`update patient_devices set active = false where user_id = '${D.one}'`);
    try {
      for (const t of ['patients', 'plans', 'plan_items', 'exercises', 'completions', 'team_members']) {
        expect(await count(D.one, t)).toBe(0);
      }
      await expect(
        asUser(fdb, D.one, `insert into completions(plan_item_id, session_date, status) values ($1,'2026-12-08','hecho')`, [ITEM.a]),
      ).rejects.toThrow();
    } finally {
      await fdb.exec(`update patient_devices set active = true where user_id = '${D.one}'`);
    }
  });

  it('paciente dado de alta (active=false): el dispositivo ve 0', async () => {
    await fdb.exec(`update patients set active = false where id = '${P.a}'`);
    try {
      for (const t of ['patients', 'plans', 'plan_items', 'exercises', 'completions', 'team_members']) {
        expect(await count(D.one, t)).toBe(0);
      }
    } finally {
      await fdb.exec(`update patients set active = true where id = '${P.a}'`);
    }
  });

  it('anon no accede a patient_devices ni a las funciones privadas', async () => {
    await fdb.exec('set role anon');
    try {
      await expect(fdb.query('select * from public.patient_devices')).rejects.toThrow();
      await expect(fdb.query('select private.my_patient_id()')).rejects.toThrow();
    } finally {
      await fdb.exec('reset role');
    }
  });
  it('Técnica en vivo: D1 guarda solo un objeto de cifras acotado; camera_key solo acepta los ejercicios conocidos', async () => {
    await asUser(fdb, D.one, `insert into completions(plan_item_id, session_date, status, camera_metrics) values ($1,'2026-12-09','hecho','{"series":[{"reps":[{"n":1,"score":90}]}]}')`, [ITEM.a]);
    const saved = await asUser<{ m: { series: unknown[] } }>(fdb, D.one, `select camera_metrics as m from completions where plan_item_id = $1 and session_date = '2026-12-09'`, [ITEM.a]);
    expect(saved.rows[0]!.m.series).toHaveLength(1);
    await expect(
      asUser(fdb, D.one, `update completions set camera_metrics = '[1,2]' where plan_item_id = $1 and session_date = '2026-12-09'`, [ITEM.a]),
    ).rejects.toThrow();
    await expect(
      asUser(fdb, D.one, `update completions set camera_metrics = jsonb_build_object('x', (select string_agg(md5(g::text), '') from generate_series(1, 2000) g)) where plan_item_id = $1`, [ITEM.a]),
    ).rejects.toThrow();
    await asUser(fdb, U.kineA, `update exercises set camera_key = 'sentadilla' where id = $1`, [EX]);
    await expect(asUser(fdb, U.kineA, `update exercises set camera_key = 'otro' where id = $1`, [EX])).rejects.toThrow();
    expect((await asUser<{ k: string }>(fdb, D.one, 'select camera_key as k from exercises')).rows).toEqual([{ k: 'sentadilla' }]);
  });

  it('Historia: D1 registra un ítem solo dentro de su vigencia; la versión nueva toma desde su fecha', async () => {
    const NEW = '30000000-0000-0000-0000-0000000000a2';
    await asUser(fdb, U.kineA, `update plan_items set active_until = '2026-12-05' where id = $1`, [ITEM.a]);
    await asUser(
      fdb,
      U.kineA,
      `insert into plan_items(id, plan_id, exercise_id, sets, reps, schedule, active_from, replaces_id)
       values ($1,$2,$3,3,12,'{"kind":"weekdays","days":[1,3,5]}','2026-12-06',$4)`,
      [NEW, PLAN.a, EX, ITEM.a],
    );
    const ins = (item: string, date: string) =>
      asUser(fdb, D.one, `insert into completions(plan_item_id, session_date, status) values ($1,$2,'hecho')`, [item, date]);
    expect((await ins(ITEM.a, '2026-12-05')).affectedRows).toBe(1); // dentro de la vigencia del ítem anterior
    await expect(ins(ITEM.a, '2026-12-06')).rejects.toThrow(); // el anterior ya terminó
    expect((await ins(NEW, '2026-12-06')).affectedRows).toBe(1);
    await expect(ins(NEW, '2026-12-04')).rejects.toThrow(); // antes de que empiece la versión nueva
    await expect(
      asUser(fdb, U.kineA, `update plan_items set active_from = '2026-12-20', active_until = '2026-12-19' where id = $1`, [NEW]),
    ).rejects.toThrow(); // vigencia al revés viola el check
  });
});

describe('Fase 4: alert_reviews', () => {
  const D = '00000000-0000-0000-0000-0000000000d1';
  let rdb: PGlite;

  beforeAll(async () => {
    rdb = await createDb();
    await rdb.exec(`
      insert into auth.users(id) values ('${U.kineA}'),('${U.kineB}'),('${U.jefe}'),('${U.coord}'),('${D}');
      insert into public.team_members(user_id, display_name, role) values
        ('${U.kineA}','Kine A','kinesiologo'),('${U.kineB}','Kine B','kinesiologo'),
        ('${U.jefe}','Jefe','jefatura'),('${U.coord}','Coord','coordinador');
      insert into public.patients(id, code, condition_label, owner_id) values
        ('${P.a}','TRX-0001','rodilla','${U.kineA}'),
        ('${P.b}','TRX-0002','hombro','${U.kineB}');
      insert into public.patient_devices(user_id, patient_id) values ('${D}','${P.a}');
      insert into public.alert_reviews(patient_id, alert_key, reviewed_by) values
        ('${P.a}','dolor:seed-a','${U.kineA}');
    `);
  });

  afterAll(async () => {
    await rdb.close();
  });

  const ins = (user: string, patient: string, key: string, by: string) =>
    asUser(rdb, user, `insert into alert_reviews(patient_id, alert_key, reviewed_by) values ($1,$2,$3)`, [patient, key, by]);

  it('kineA marca alerta de su paciente', async () => {
    await expect(ins(U.kineA, P.a, 'dolor:1', U.kineA)).resolves.toBeDefined();
  });

  it('kineA no marca alerta de paciente de kineB', async () => {
    await expect(ins(U.kineA, P.b, 'dolor:2', U.kineA)).rejects.toThrow();
  });

  it('coordinador marca y ve las de cualquier paciente; kineB no ve las de kineA', async () => {
    await expect(ins(U.coord, P.b, 'dolor:3', U.coord)).resolves.toBeDefined();
    const c = await asUser(rdb, U.coord, 'select 1 from alert_reviews');
    expect(c.rows.length).toBeGreaterThanOrEqual(3);
    const b = await asUser<{ patient_id: string }>(rdb, U.kineB, 'select patient_id from alert_reviews');
    expect(b.rows.every((r) => r.patient_id === P.b)).toBe(true);
  });

  it('jefatura no inserta ni lee', async () => {
    await expect(ins(U.jefe, P.a, 'dolor:4', U.jefe)).rejects.toThrow();
    const r = await asUser(rdb, U.jefe, 'select 1 from alert_reviews');
    expect(r.rows).toHaveLength(0);
  });

  it('reviewed_by distinto de quien inserta se rechaza', async () => {
    await expect(ins(U.kineA, P.a, 'dolor:5', U.coord)).rejects.toThrow();
  });

  it('la misma alert_key dos veces viola unique', async () => {
    await expect(ins(U.kineA, P.a, 'dolor:seed-a', U.kineA)).rejects.toThrow();
  });

  it('sin update ni delete', async () => {
    await expect(asUser(rdb, U.kineA, `update alert_reviews set alert_key = 'x'`)).rejects.toThrow();
    await expect(asUser(rdb, U.kineA, `delete from alert_reviews`)).rejects.toThrow();
  });

  it('dispositivo de paciente ve 0 filas', async () => {
    const r = await asUser(rdb, D, 'select 1 from alert_reviews');
    expect(r.rows).toHaveLength(0);
  });
});

describe('Nombres cifrados', () => {
  const D = '00000000-0000-0000-0000-0000000000d1';
  const SALT = 'x'.repeat(24);
  const WRAPPED = 'w'.repeat(80);
  const CT = 'c'.repeat(60);
  let ndb: PGlite;

  beforeAll(async () => {
    ndb = await createDb();
    await ndb.exec(`
      insert into auth.users(id) values ('${U.kineA}'),('${U.kineB}'),('${U.jefe}'),('${U.admin}'),('${D}');
      insert into public.team_members(user_id, display_name, role) values
        ('${U.kineA}','Kine A','kinesiologo'),('${U.kineB}','Kine B','kinesiologo'),
        ('${U.jefe}','Jefe','jefatura'),('${U.admin}','Admin','admin');
      insert into public.patients(id, code, condition_label, owner_id) values
        ('${P.a}','TRX-0001','rodilla','${U.kineA}'),('${P.b}','TRX-0002','hombro','${U.kineB}');
      insert into public.patient_devices(user_id, patient_id) values ('${D}','${P.a}');
    `);
    for (const u of [U.kineA, U.kineB, U.admin]) await key(u);
    await name(U.kineA, P.a);
  });

  afterAll(async () => {
    await ndb.close();
  });

  const key = (u: string, owner = u) =>
    asUser(ndb, u, `insert into name_keys(user_id, salt, iterations, wrapped_key) values ($1,$2,600000,$3)`, [owner, SALT, WRAPPED]);
  const name = (u: string, patient: string, owner = u) =>
    asUser(ndb, u, `insert into patient_names(user_id, patient_id, ciphertext) values ($1,$2,$3)`, [owner, patient, CT]);
  const count = async (u: string, table: string) => (await asUser(ndb, u, `select * from ${table}`)).rows.length;

  it('cada persona ve solo su llave y sus nombres; ni admin, ni jefatura, ni el paciente ven los ajenos', async () => {
    expect(await count(U.kineA, 'patient_names')).toBe(1);
    for (const u of [U.kineB, U.admin, U.jefe, D]) expect(await count(u, 'patient_names')).toBe(0);
    for (const u of [U.kineA, U.kineB, U.admin]) expect(await count(u, 'name_keys')).toBe(1);
    for (const u of [U.jefe, D]) expect(await count(u, 'name_keys')).toBe(0);
  });

  it('no se puede escribir a nombre de otra persona ni sobre un paciente ajeno', async () => {
    await expect(name(U.kineB, P.a)).rejects.toThrow();
    await expect(name(U.kineB, P.b, U.kineA)).rejects.toThrow();
    await expect(key(U.jefe)).rejects.toThrow();
    await expect(key(D)).rejects.toThrow();
    const r = await asUser(ndb, U.admin, `update patient_names set ciphertext = $1`, ['z'.repeat(60)]);
    expect(r.affectedRows).toBe(0);
  });

  it('anon no accede', async () => {
    await ndb.exec('set role anon');
    try {
      await expect(ndb.query('select * from public.patient_names')).rejects.toThrow();
      await expect(ndb.query('select * from public.name_keys')).rejects.toThrow();
    } finally {
      await ndb.exec('reset role');
    }
  });

  it('al reasignar se borra el nombre del tratante anterior; al empezar de nuevo, los propios', async () => {
    await name(U.admin, P.a);
    await asUser(ndb, U.admin, `update patients set owner_id = $1 where id = $2`, [U.kineB, P.a]);
    const left = await ndb.query<{ user_id: string }>('select user_id from public.patient_names');
    expect(left.rows).toEqual([{ user_id: U.admin }]);
    await asUser(ndb, U.admin, 'delete from name_keys where user_id = $1', [U.admin]);
    expect((await ndb.query('select 1 from public.patient_names')).rows).toHaveLength(0);
  });
});

describe('creación de ejercicios (0009)', () => {
  let edb: PGlite;
  beforeAll(async () => {
    edb = await createDb();
    await edb.exec(`
      insert into auth.users(id) values ('${U.kineA}'),('${U.kineB}'),('${U.jefe}'),('${U.inactivo}');
      insert into public.team_members(user_id, display_name, role, active) values
        ('${U.kineA}','Kine A','kinesiologo',true),('${U.kineB}','Kine B','kinesiologo',true),
        ('${U.jefe}','Jefe','jefatura',true),('${U.inactivo}','Inactivo','kinesiologo',false);
    `);
  });
  afterAll(() => edb.close());

  const add = (cols: string, vals: string) =>
    edb.query(`insert into exercises(title, media_type, created_by, ${cols}) values ('x', 'image', '${U.kineA}', ${vals})`);

  it('límites de la dosis, la figura y las reglas', async () => {
    await add('dose_type, default_duration_seconds', `'tiempo', 30`);
    await expect(add('dose_type', `'otro'`)).rejects.toThrow();
    await expect(add('default_duration_seconds', '4')).rejects.toThrow();
    await expect(add('dose_type, camera_key', `'sostener', 'curl'`)).rejects.toThrow();
    await add('camera_key, camera_rules', `'curl', '{"reposo":155}'`);
    await expect(add('camera_rules', `'[1]'`)).rejects.toThrow();
    // relleno que no se comprime: 200 md5 distintos
    await expect(add('camera_rules', `(select jsonb_build_object('a', string_agg(md5(i::text), '')) from generate_series(1, 200) i)`)).rejects.toThrow();
  });

  it('ai_usage: cada miembro agrega y ve solo lo suyo, sin poner la fecha, editar ni borrar', async () => {
    const use = (u: string, forUser = u) => asUser(edb, u, `insert into ai_usage(user_id, kind) values ($1, 'video')`, [forUser]);
    await use(U.kineA);
    await use(U.kineB);
    expect((await asUser<{ user_id: string }>(edb, U.kineA, 'select user_id from ai_usage')).rows).toEqual([{ user_id: U.kineA }]);
    await expect(use(U.kineA, U.kineB)).rejects.toThrow();
    await expect(use(U.jefe)).rejects.toThrow();
    await expect(use(U.inactivo)).rejects.toThrow();
    await expect(asUser(edb, U.kineA, `insert into ai_usage(user_id, kind, at) values ($1, 'video', '2020-01-01')`, [U.kineA])).rejects.toThrow();
    await expect(asUser(edb, U.kineA, `update ai_usage set kind = 'video'`)).rejects.toThrow();
    await expect(asUser(edb, U.kineA, 'delete from ai_usage')).rejects.toThrow();
  });
});

describe('protocolos por fase (0012)', () => {
  let pdb: PGlite;
  const PR = { a: '50000000-0000-0000-0000-00000000000a', c: '50000000-0000-0000-0000-0000000000c0' };
  const PH = '60000000-0000-0000-0000-00000000000a';
  beforeAll(async () => {
    pdb = await createDb();
    await pdb.exec(`
      insert into auth.users(id) values ('${U.kineA}'),('${U.kineB}'),('${U.coord}'),('${U.jefe}'),('${U.inactivo}');
      insert into public.team_members(user_id, display_name, role, active) values
        ('${U.kineA}','Kine A','kinesiologo',true),('${U.kineB}','Kine B','kinesiologo',true),
        ('${U.coord}','Coord','coordinador',true),('${U.jefe}','Jefe','jefatura',true),
        ('${U.inactivo}','Inactivo','kinesiologo',false);
      insert into public.exercises(id, title, media_type, created_by) values ('${EX}','Sentadilla','video_link','${U.kineA}');
      insert into public.patients(id, code, condition_label, owner_id) values ('${P.a}','TRX-0001','rodilla','${U.kineA}');
    `);
  });
  afterAll(() => pdb.close());

  it('kine crea su protocolo, fase y ejercicio; no a nombre de otro', async () => {
    await asUser(pdb, U.kineA, `insert into protocols(id, name, created_by) values ($1, 'Rodilla post LCA', $2)`, [PR.a, U.kineA]);
    await asUser(pdb, U.kineA, `insert into protocol_phases(id, protocol_id, name, weeks) values ($1, $2, 'Fase 1', 2)`, [PH, PR.a]);
    await asUser(
      pdb,
      U.kineA,
      `insert into protocol_items(phase_id, exercise_id, sets, reps, schedule) values ($1, $2, 3, 10, '{"kind":"weekdays","days":[1,3,5]}')`,
      [PH, EX],
    );
    await expect(asUser(pdb, U.kineA, `insert into protocols(name, created_by) values ('Ajeno', $1)`, [U.kineB])).rejects.toThrow();
  });

  it('todos los roles leen; otro kine no edita; coordinación sí; jefatura e inactivo no escriben', async () => {
    for (const u of [U.kineB, U.coord, U.jefe]) {
      expect((await asUser<{ n: number }>(pdb, u, 'select count(*)::int n from protocol_items')).rows[0]!.n).toBe(1);
    }
    expect((await asUser(pdb, U.kineB, `update protocols set name = 'Cambiado' where id = $1`, [PR.a])).affectedRows).toBe(0);
    await expect(asUser(pdb, U.kineB, `insert into protocol_phases(protocol_id, name) values ($1, 'Fase X')`, [PR.a])).rejects.toThrow();
    expect((await asUser(pdb, U.kineB, `delete from protocol_items`)).affectedRows).toBe(0);
    expect((await asUser(pdb, U.coord, `update protocol_phases set weeks = 3 where id = $1`, [PH])).affectedRows).toBe(1);
    await expect(asUser(pdb, U.jefe, `insert into protocols(name, created_by) values ('Jefe', $1)`, [U.jefe])).rejects.toThrow();
    await expect(asUser(pdb, U.inactivo, `insert into protocols(name, created_by) values ('Inactivo', $1)`, [U.inactivo])).rejects.toThrow();
    expect((await asUser(pdb, U.inactivo, 'select count(*)::int n from protocols')).rows[0]).toEqual({ n: 0 });
  });

  it('protocolos sin delete; límites de nombre y semanas', async () => {
    await expect(asUser(pdb, U.coord, `delete from protocols where id = $1`, [PR.a])).rejects.toThrow();
    await expect(asUser(pdb, U.kineA, `insert into protocols(name, created_by) values ('ab', $1)`, [U.kineA])).rejects.toThrow();
    await expect(asUser(pdb, U.kineA, `insert into protocol_phases(protocol_id, name, weeks) values ($1, 'F', 60)`, [PR.a])).rejects.toThrow();
  });

  it('una pauta guarda de qué protocolo y fase salió; borrar la fase deja el protocolo', async () => {
    await asUser(
      pdb,
      U.kineA,
      `insert into plans(patient_id, start_date, end_date, protocol_id, protocol_phase_id) values ($1, '2026-12-01', '2026-12-14', $2, $3)`,
      [P.a, PR.a, PH],
    );
    await asUser(pdb, U.coord, `delete from protocol_phases where id = $1`, [PH]);
    const r = await asUser<{ protocol_id: string; protocol_phase_id: string | null }>(pdb, U.kineA, 'select protocol_id, protocol_phase_id from plans');
    expect(r.rows).toEqual([{ protocol_id: PR.a, protocol_phase_id: null }]);
  });

  it('anon no ve protocolos', async () => {
    await pdb.exec('set role anon');
    try {
      await expect(pdb.query('select * from public.protocols')).rejects.toThrow();
    } finally {
      await pdb.exec('reset role');
    }
  });
});

describe('cierre de ciclos (0013): registro de cambios, umbral y revisión con acción', () => {
  let adb: PGlite;
  const PL = '20000000-0000-0000-0000-0000000000a1';
  const IT = '30000000-0000-0000-0000-0000000000a1';
  beforeAll(async () => {
    adb = await createDb();
    await adb.exec(`
      insert into auth.users(id) values ('${U.kineA}'),('${U.kineB}'),('${U.coord}'),('${U.jefe}');
      insert into public.team_members(user_id, display_name, role) values
        ('${U.kineA}','Kine A','kinesiologo'),('${U.kineB}','Kine B','kinesiologo'),
        ('${U.coord}','Coord','coordinador'),('${U.jefe}','Jefe','jefatura');
      insert into public.exercises(id, title, media_type, created_by) values ('${EX}','Sentadilla','video_link','${U.kineA}');
      insert into public.patients(id, code, condition_label, owner_id) values ('${P.a}','TRX-0001','rodilla','${U.kineA}');
    `);
  });
  afterAll(() => adb.close());

  const log = (u: string) => asUser<{ action: string; detail: Record<string, unknown> }>(adb, u, 'select action, detail from audit_log order by at, action');

  it('cambios de pauta quedan registrados con quién los hizo; un cambio de versión es una sola línea', async () => {
    await asUser(adb, U.kineA, `insert into plans(id, patient_id, start_date, end_date) values ($1, $2, '2026-12-01', '2026-12-31')`, [PL, P.a]);
    await asUser(adb, U.kineA, `insert into plan_items(id, plan_id, exercise_id, sets, reps, schedule) values ($1, $2, $3, 3, 10, '{"kind":"weekdays","days":[1]}')`, [IT, PL, EX]);
    await asUser(adb, U.kineA, `update plan_items set position = 5 where id = $1`, [IT]); // solo orden: sin línea
    await asUser(
      adb,
      U.kineA,
      `insert into plan_items(plan_id, exercise_id, sets, reps, schedule, active_from, replaces_id) values ($1, $2, 3, 12, '{"kind":"weekdays","days":[1]}', '2026-12-10', $3)`,
      [PL, EX, IT],
    );
    await asUser(adb, U.kineA, `update plan_items set active_until = '2026-12-09' where id = $1`, [IT]);
    await asUser(adb, U.coord, `update patients set owner_id = $1 where id = $2`, [U.kineB, P.a]);
    const rows = (await log(U.coord)).rows;
    expect(rows.map((r) => r.action)).toEqual(['paciente_creado', 'pauta_creada', 'ejercicio_cambiado', 'reasignado']);
    const changed = rows.find((r) => r.action === 'ejercicio_cambiado')!.detail;
    expect(changed).toMatchObject({ ejercicio: 'Sentadilla', reps: 12, actor: 'Kine A', antes: { reps: 10 } });
    expect(rows.find((r) => r.action === 'reasignado')!.detail).toMatchObject({ de: 'Kine A', a: 'Kine B', actor: 'Coord' });
  });

  it('lo leen quienes ven al paciente; jefatura no; nadie escribe a mano', async () => {
    expect((await log(U.kineB)).rows.length).toBeGreaterThan(0); // ahora es su paciente
    expect((await log(U.kineA)).rows).toEqual([]); // ya no lo ve
    expect((await log(U.jefe)).rows).toEqual([]);
    await expect(asUser(adb, U.coord, `insert into audit_log(action, entity) values ('x', 'y')`)).rejects.toThrow();
    await expect(asUser(adb, U.coord, `delete from audit_log`)).rejects.toThrow();
  });

  it('umbral de dolor por paciente entre 3 y 10; revisión con acción válida y nota acotada', async () => {
    await asUser(adb, U.kineB, `update patients set pain_alert_min = 5 where id = $1`, [P.a]);
    await expect(asUser(adb, U.kineB, `update patients set pain_alert_min = 2 where id = $1`, [P.a])).rejects.toThrow();
    await asUser(adb, U.kineB, `insert into alert_reviews(patient_id, alert_key, reviewed_by, action, note) values ($1, 'dolor:x', $2, 'contacto', 'Llamé')`, [P.a, U.kineB]);
    await expect(
      asUser(adb, U.kineB, `insert into alert_reviews(patient_id, alert_key, reviewed_by, action) values ($1, 'dolor:y', $2, 'otra')`, [P.a, U.kineB]),
    ).rejects.toThrow();
    const rows = (await log(U.kineB)).rows.map((r) => r.action);
    expect(rows).toEqual(expect.arrayContaining(['umbral_dolor', 'alerta_revisada']));
  });
});
