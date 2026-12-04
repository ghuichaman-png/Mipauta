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
