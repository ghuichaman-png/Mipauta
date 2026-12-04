import { PGlite } from '@electric-sql/pglite';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const MIGRATIONS_DIR = join(__dirname, '..', 'migrations');

// Emula lo mínimo de Supabase: schema auth, auth.uid() y el rol "authenticated".
const SUPABASE_SHIM = `
  create schema auth;
  create table auth.users (id uuid primary key);
  create function auth.uid() returns uuid language sql stable as
    $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  create role authenticated nologin;
  create role anon nologin;
  grant usage on schema public, auth to authenticated, anon;
  grant execute on function auth.uid() to authenticated, anon;
  -- Como Supabase: privilegios amplios por defecto para anon y authenticated (0003 los ajusta).
  alter default privileges in schema public grant all on tables to authenticated, anon;
  alter default privileges in schema public grant execute on functions to authenticated, anon;
`;

/** Crea una BD en memoria con el shim de Supabase y todas las migraciones aplicadas en orden. */
export async function createDb(): Promise<PGlite> {
  const db = new PGlite();
  await db.exec(SUPABASE_SHIM);
  const files = readdirSync(MIGRATIONS_DIR)
    .filter((f) => f.endsWith('.sql'))
    .sort();
  for (const f of files) {
    await db.exec(readFileSync(join(MIGRATIONS_DIR, f), 'utf8'));
  }
  return db;
}

/**
 * Ejecuta una consulta como el usuario autenticado `userId` (RLS aplicada).
 * `userId = null` simula una sesión autenticada sin claim `sub`.
 */
export async function asUser<T = Record<string, unknown>>(
  db: PGlite,
  userId: string | null,
  sql: string,
  params: unknown[] = [],
): Promise<{ rows: T[]; affectedRows?: number }> {
  await db.exec('set role authenticated');
  await db.query(`select set_config('request.jwt.claim.sub', $1, false)`, [userId ?? '']);
  try {
    const res = await db.query<T>(sql, params);
    return { rows: res.rows, affectedRows: res.affectedRows };
  } finally {
    await db.exec(`reset role; select set_config('request.jwt.claim.sub', '', false)`);
  }
}
