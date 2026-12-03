# Fase 1 — Fundaciones: Implementation Plan

> **For agentic workers:** Ejecuta tarea por tarea. Steps usan checkbox (`- [ ]`). Lee también el spec.

**Goal:** Monorepo con lógica de adherencia probada, esquema Supabase con RLS probado, y panel web Next.js con login del equipo y navegación por rol.

**Architecture:** npm workspaces. `packages/shared` = tipos + lógica pura (sin dependencias de red). `supabase/migrations` = SQL fuente de verdad; se prueba con PGlite (Postgres en proceso, no hay Docker) emulando `auth.uid()`. `apps/web` = Next.js App Router + `@supabase/ssr`.

**Tech Stack:** Node 26, npm 11 workspaces, TypeScript 5 strict, Vitest, @electric-sql/pglite, Next.js 15 (App Router), @supabase/ssr, @supabase/supabase-js.

**Spec:** `docs/superpowers/specs/2026-12-03-seguimiento-ejercicios-design.md`

## Global Constraints
- Ningún campo de paciente puede contener nombre, RUT, teléfono, correo ni fecha de nacimiento. Paciente = `code` + `condition_label`.
- Roles exactos: `kinesiologo`, `coordinador`, `jefatura`, `admin`.
- Formato de código de paciente: `TRX-` + 4 dígitos (ej. `TRX-0142`).
- UI en español.
- TypeScript `strict: true` en todos los paquetes.
- Ningún secreto en el repo: solo `.env.example`; `.env*` en `.gitignore` (excepto `.env.example`).
- Fechas de sesión como `YYYY-MM-DD` (fecha local, sin hora).

## Review Focus
1. Kine intentando leer/editar pacientes de otro kine → RLS debe devolver 0 filas / rechazar (test en Task 3).
2. `jefatura` intentando escribir (insert/update) → rechazado; solo lectura (Task 3).
3. Pauta con período sin sesiones programadas (ej. rango vacío o fin < inicio) → adherencia `null`, nunca división por cero / NaN (Task 2).
4. Registros duplicados del mismo ítem y fecha → cuentan una vez (constraint único en Task 3 + test en Task 2).
5. Usuario autenticado sin fila en `team_members` → panel lo manda a "sin acceso", no muestra datos (Task 4).

---

### Task 1: Monorepo y tooling

**Files:**
- Create: `package.json` (workspaces `apps/*`, `packages/*`; scripts `test`, `typecheck`), `tsconfig.base.json`, `.gitignore`, `.env.example`, `README.md` (cómo correr), `packages/shared/package.json`, `packages/shared/tsconfig.json`, `packages/shared/vitest.config.ts`, `packages/shared/src/index.ts`

- [ ] `git init`, crear archivos; `npm install` en raíz.
- [ ] Verificar: `npm run typecheck` y `npm test` terminan con exit 0 (sin tests aún: Vitest con `passWithNoTests`).
- [ ] Commit `chore: monorepo base`.

### Task 2: Lógica de programación y adherencia (`packages/shared`)

**Files:**
- Create: `packages/shared/src/types.ts`, `packages/shared/src/schedule.ts`, `packages/shared/src/adherence.ts`, `packages/shared/src/patientCode.ts`
- Test: `packages/shared/src/schedule.test.ts`, `adherence.test.ts`, `patientCode.test.ts`

**Interfaces (Produces):**
```ts
export type Role = 'kinesiologo' | 'coordinador' | 'jefatura' | 'admin';
export type Weekday = 0|1|2|3|4|5|6; // 0 = domingo
export type Schedule = { kind: 'weekdays'; days: Weekday[] };
export type CompletionStatus = 'hecho' | 'no_pude';
export interface PlanItem { id: string; schedule: Schedule; }
export interface Completion { planItemId: string; date: string; status: CompletionStatus; pain?: number | null; }
export function scheduledDates(schedule: Schedule, start: string, end: string): string[];
export function adherence(items: PlanItem[], completions: Completion[], start: string, end: string): { scheduled: number; done: number; rate: number | null };
export function formatPatientCode(n: number): string;      // 142 -> 'TRX-0142'
export function isValidPatientCode(code: string): boolean;  // /^TRX-\d{4}$/
```

- [ ] Tests (escribir primero, verificar que fallan):
  - `scheduledDates({kind:'weekdays',days:[1,3,5]}, '2026-12-07', '2026-12-13')` → `['2026-12-07','2026-12-09','2026-12-11']`.
  - `scheduledDates(..., '2026-12-10', '2026-12-01')` → `[]`.
  - `adherence` con 2 ítems × 3 sesiones = 6 programadas, 3 `hecho`, 1 `no_pude` → `{scheduled:6, done:3, rate:0.5}`.
  - Completions duplicadas (mismo `planItemId`+`date`, ambas `hecho`) cuentan 1.
  - Completion en fecha no programada o fuera de rango no suma.
  - Período sin sesiones → `rate: null`.
  - `formatPatientCode(142)==='TRX-0142'`; `formatPatientCode(10000)` lanza error; `isValidPatientCode('TRX-14')===false`.
- [ ] Implementar. Fechas: parsear `YYYY-MM-DD` como UTC para evitar desfases de zona horaria.
- [ ] `npm test -w packages/shared` → PASS. Exportar todo desde `index.ts`.
- [ ] Commit `feat(shared): schedule and adherence logic`.

### Task 3: Esquema Supabase + RLS con tests en PGlite

**Files:**
- Create: `supabase/migrations/0001_schema.sql`, `supabase/migrations/0002_rls.sql`, `supabase/tests/package.json` (workspace `@app/db-tests`), `supabase/tests/harness.ts`, `supabase/tests/rls.test.ts`
- Modify: `package.json` raíz (agregar `supabase/tests` a workspaces)

**Esquema (`0001`):** enum `team_role` con los 4 roles. Tablas: `team_members(user_id uuid pk references auth.users, display_name, role, active bool)`, `patients(id, code unique check ~ '^TRX-\d{4}$', condition_label, owner_id → team_members, active, created_at)`, `device_links(id, patient_id, qr_token_hash, pin_hash, expires_at, used_at)`, `exercises(id, title, description, body_region, media_type check in ('video_upload','video_link','image'), media_url, storage_path, created_by)`, `plans(id, patient_id, start_date, end_date check end_date >= start_date)`, `plan_items(id, plan_id, exercise_id, sets, reps, duration_seconds, schedule jsonb, notes)`, `completions(id, plan_item_id, session_date date, status check in ('hecho','no_pude'), pain smallint check 0..10, difficulty smallint check 1..5, note text check length<=280, created_at, unique(plan_item_id, session_date))`, `audit_log(id, actor_id, action, entity, entity_id, at)`. Funciones `is_role(team_role[]) returns bool` y `current_role()` security definer, `search_path=''`.

**RLS (`0002`):** habilitar en todas las tablas.
- `patients`: select/insert/update si `owner_id = auth.uid()` o rol ∈ {coordinador, admin}; select también para `jefatura`. Delete: nadie (se usa `active=false`).
- `plans`/`plan_items`/`completions`: acceso derivado del paciente (mismo criterio vía `exists`). `jefatura` solo select.
- `exercises`: select para cualquier miembro activo; insert/update para kinesiologo/coordinador/admin.
- `team_members`: select propio + coordinador/jefatura/admin; escritura solo admin.
- `device_links`: solo dueño del paciente / coordinador / admin. Acceso del dispositivo del paciente se resuelve en Fase 3 (Edge Function), no aquí.

**Harness:** PGlite crea schema `auth` con tabla `users(id uuid)` y `auth.uid()` = `nullif(current_setting('request.jwt.claim.sub', true),'')::uuid`, rol `authenticated`; aplica migraciones en orden; helper `asUser(id, sql)` hace `set role authenticated; set request.jwt.claim.sub = ...`.

- [ ] Tests (primero): seed con kineA, kineB, coord, jefe, admin y un paciente de cada kine.
  - kineA `select * from patients` → solo su paciente.
  - kineA `update patients` de kineB → 0 filas afectadas.
  - coord ve ambos pacientes.
  - jefe `select` ve ambos; `insert into patients` → error.
  - kineA no ve `completions` del paciente de kineB.
  - insert de completion duplicada (mismo ítem y fecha) → error de unicidad.
  - `insert patients(code='JUAN')` → viola check.
  - usuario sin fila en `team_members` → 0 filas en todas las tablas.
- [ ] Escribir migraciones; `npm test -w @app/db-tests` → PASS.
- [ ] Commit `feat(db): schema and RLS policies with tests`.

### Task 4: Panel web — login y roles

**Files:**
- Create: `apps/web` (Next.js App Router, TS): `src/lib/supabase/server.ts`, `src/lib/supabase/client.ts`, `src/middleware.ts`, `src/lib/access.ts`, `src/app/login/page.tsx`, `src/app/(panel)/layout.tsx`, `src/app/(panel)/page.tsx`, `src/app/sin-acceso/page.tsx`
- Test: `apps/web/src/lib/access.test.ts`

**Interfaces:**
- Consumes: `Role` de `@app/shared`.
- Produces: `navForRole(role: Role | null): { href: string; label: string }[]` y `canAccess(role: Role | null, path: string): boolean` en `access.ts`.
  - `kinesiologo`: Pacientes, Biblioteca. `coordinador`: Pacientes, Biblioteca, Equipo. `jefatura`: Reportes. `admin`: todo + Usuarios. `null` → `[]`.

- [ ] Tests (primero): `navForRole(null)` → `[]`; `canAccess('jefatura','/pacientes')===false`; `canAccess('admin','/usuarios')===true`; `canAccess('kinesiologo','/reportes')===false`.
- [ ] Implementar `access.ts`; login email+contraseña con Supabase Auth; middleware refresca sesión y redirige a `/login` sin sesión; layout del panel lee `team_members` del usuario: sin fila o `active=false` → redirect `/sin-acceso`; ruta no permitida → redirect a `/`. Páginas destino como placeholders "Próximamente" (Fase 2).
- [ ] `npm test -w apps/web` PASS; `npm run build -w apps/web` compila con `.env.example` copiado a `.env.local` de valores falsos.
- [ ] Commit `feat(web): team login and role-based navigation`.

## Fuera de esta fase
CRUD biblioteca/pautas/pacientes, QR/PIN, app Expo, reportes, deploy — fases 2–5.
