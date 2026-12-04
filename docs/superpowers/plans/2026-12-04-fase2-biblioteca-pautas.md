# Fase 2 — Biblioteca, pacientes, pautas, QR y usuarios: Implementation Plan

> **For agentic workers:** Ejecuta tarea por tarea con TDD. Steps usan checkbox (`- [ ]`). Lee el spec y las referencias visuales.

**Goal:** Que el equipo pueda, desde el panel web: gestionar la biblioteca de ejercicios (videos subidos, links, imágenes), crear pacientes anónimos, programar pautas, generar el QR de vinculación, y (admin) invitar y gestionar usuarios del equipo — con la estética KinePulso.

**Architecture:** Migración 0005 (columnas nuevas, código de paciente automático, Storage, política de edición de ejercicios). Lógica pura y validaciones en `packages/shared` (zod). Panel Next.js con Server Actions que usan el cliente Supabase del usuario (RLS decide). Solo la gestión de usuarios usa la `service_role` key, en servidor, tras verificar que quien llama es admin.

**Tech Stack:** lo de Fase 1 + Tailwind CSS v4 (`@tailwindcss/postcss`), `next/font/google` (Manrope, Instrument Sans, Fira Code), Material Symbols Outlined (Google Fonts), `zod`, `qrcode` (+ `@types/qrcode`).

**Spec:** `docs/superpowers/specs/2026-12-03-seguimiento-ejercicios-design.md`
**Referencias visuales:** `docs/referencias-visuales/stitch_home_rehab_tracker/` — `kinepulso_design_system.md` (tokens) y `biblioteca_de_ejercicios_profesional/code.html`, `panel_cl_nico_pautas_y_adherencia/code.html`. Son mockups: tomar layout, componentes, textos y tokens; **no** copiar el Tailwind CDN ni los datos de ejemplo.

## Global Constraints
- **Anonimato por sobre el mockup:** donde el mockup muestra nombre o foto del paciente, usar `code` (ej. `TRX-0142`) + `condition_label`; avatar = ícono genérico (`person`) o las 2 últimas cifras del código. Nunca campos de nombre, RUT, teléfono, correo o foto de paciente.
- Terminología fija (del design system): *pauta*, *tratante/profesional*, *adherencia real*, *sensación*, *escala EVA (0–10)*. Sentence case. Verbos: *Crear ejercicio*, *Añadir ejercicio*, *Programar pauta*.
- Tokens exactos de `kinepulso_design_system.md` (colores modo claro, tipografías, radios, spacing) como tema Tailwind v4 (`@theme` en `globals.css`). Solo modo claro en esta fase; los nombres de tokens deben permitir agregar oscuro después.
- Cifras (series, reps, %, EVA, códigos) en Fira Code con `tabular-nums`.
- Panel desktop ≥1024px: sidebar 240px como el mockup.
- Roles exactos de Fase 1. RLS sigue siendo la protección real; los chequeos en la UI son solo comodidad.
- `SUPABASE_SERVICE_ROLE_KEY` solo en servidor (sin prefijo `NEXT_PUBLIC_`), solo en `apps/web/src/lib/supabase/admin.ts` con `import 'server-only'`. Añadirla a `.env.example` con valor vacío.
- Storage: bucket privado `exercise-media`, máx. 50 MB, tipos `video/mp4`, `video/webm`, `image/jpeg`, `image/png`, `image/webp`. Ruta `exercises/{exercise_id}/{uuid}.{ext}`. Mostrar con URL firmada (1 h).
- Links de video: solo `https://` de `youtube.com`, `youtu.be`, `drive.google.com`.
- Token QR: 32 bytes aleatorios (`crypto.randomBytes`) en base64url; en BD solo `sha256` hex. Expira a los 7 días. Mostrar el QR una sola vez. Contenido del QR: `kinepulso://vincular?t=<token>`.
- UI en español.

## Review Focus
1. Kine editando un ejercicio creado por otro kine → rechazado (solo creador, coordinador o admin) (Task 1).
2. Dos kines creando paciente a la vez → códigos distintos, sin colisión (secuencia en BD) (Task 1).
3. Generar un QR nuevo para un paciente → los QR anteriores sin usar quedan revocados (Task 1 + Task 5).
4. Link de video malicioso o no soportado (`javascript:`, `http://`, otro dominio) → rechazado por el validador, nunca renderizado (Task 2).
5. No-admin invocando la Server Action de invitar/cambiar rol → rechazado antes de tocar la service key (Task 6).

---

### Task 1: Migración 0005 + tests de BD

**Files:**
- Create: `supabase/migrations/0005_fase2.sql`
- Modify: `supabase/tests/harness.ts` (shim mínimo de `storage` solo si hace falta para que la migración aplique; las políticas de Storage se verifican manualmente en Supabase), `supabase/tests/rls.test.ts`

**Cambios:**
- `exercises`: + `phase_label text` (ej. "Fase 2"), `default_sets int`, `default_reps int`, `hold_seconds int`, `execution_hint text` (≤ 80), `instructions text[]` (pasos numerados), `created_at timestamptz default now()`, `active bool default true`.
- Política `exercises_update`: reemplazar por `created_by = auth.uid()` **o** rol ∈ {coordinador, admin} (kinesiólogo solo los suyos). Sin delete (se usa `active=false`).
- `plan_items`: + `hold_seconds int`, `position int not null default 0`.
- `patients.code`: `default` desde secuencia `public.patient_code_seq` → `'TRX-' || lpad(nextval(...)::text, 4, '0')`. Grant usage de la secuencia a `authenticated`.
- `device_links`: `pin_hash` pasa a nullable (el paciente fija el PIN en Fase 3); + `revoked_at timestamptz`, `created_at timestamptz default now()`, `created_by uuid`. Función `private.revoke_device_links(pid uuid)` no necesaria: hacerlo en la Server Action con `update ... set revoked_at = now() where patient_id = $1 and used_at is null and revoked_at is null` (RLS lo permite al dueño).
- Storage: insertar bucket `exercise-media` (privado, límite y mime types de Global Constraints) y políticas en `storage.objects`: select para miembros activos del equipo (`private.is_role` con los 4 roles); insert/update para kinesiologo/coordinador/admin; ruta debe empezar con `exercises/`. Envolver la parte de Storage en `do $$ begin if exists (select 1 from pg_namespace where nspname='storage') then ... end if; end $$` para que PGlite la salte.
- Grants: como 0003 (authenticated sobre tablas/secuencia; nada para anon).

- [ ] Tests primero (en `rls.test.ts`):
  - kineA crea ejercicio; kineB `update exercises set title='x' where id=<de kineA>` → 0 filas; coord → 1 fila.
  - Insert de paciente sin `code` → `TRX-0001`, siguiente `TRX-0002` (formato `^TRX-\d{4}$`).
  - Dueño puede `update device_links set revoked_at=now()` de su paciente; kineB no (0 filas); jefatura no ve device_links.
  - `insert device_links` con `pin_hash` null → ok.
- [ ] Escribir migración; `npm test -w @app/db-tests` → PASS (todos, incluidos los 25 previos).
- [ ] Commit `feat(db): fase 2 schema (exercise fields, patient code sequence, device link revocation, storage)`.

### Task 2: Validaciones y utilidades puras (`packages/shared`)

**Files:**
- Create: `packages/shared/src/validation.ts`, `packages/shared/src/media.ts`, `packages/shared/src/week.ts`
- Test: `validation.test.ts`, `media.test.ts`, `week.test.ts`
- Modify: `packages/shared/package.json` (+ `zod`), `src/index.ts`

**Interfaces (Produces):**
```ts
export const BODY_REGIONS = ['Rodilla','Hombro','Lumbar','Cervical','Cadera','Tobillo','Codo','Muñeca/Mano','Otro'] as const;
export const exerciseInput: z.ZodType<ExerciseInput>;   // title 3–80, description ≤ 500, body_region ∈ BODY_REGIONS, phase_label ≤ 30, default_sets/reps 1–50, hold_seconds 0–300, execution_hint ≤ 80, instructions ≤ 10 pasos de ≤ 200, media_type, media_url (requerido y válido si video_link)
export const patientInput: z.ZodType<PatientInput>;     // condition_label 3–60; rechaza si contiene patrón de RUT (/\d{1,2}\.?\d{3}\.?\d{3}-[\dkK]/), email o >= 8 dígitos seguidos
export const planInput: z.ZodType<PlanInput>;           // start_date/end_date YYYY-MM-DD, end >= start, duración ≤ 365 días
export const planItemInput: z.ZodType<PlanItemInput>;   // exercise_id uuid, sets/reps 1–50 (opcionales), duration_seconds/hold_seconds 0–3600, schedule Schedule con ≥1 día, notes ≤ 200
export function parseVideoLink(url: string): { provider: 'youtube' | 'drive'; embedUrl: string } | null;
export function formatDose(i: { sets?: number|null; reps?: number|null; duration_seconds?: number|null; hold_seconds?: number|null }): string; // "3 series · 12 reps · 3s pausa"
export function formatDays(days: Weekday[]): string;    // [1,3,5] -> "Lun · Mié · Vie"; 7 días -> "Diario"
export function treatmentWeek(start: string, today: string): number | null; // semana 1-based; null si today < start
```
- [ ] Tests primero, incluyendo: `parseVideoLink('https://youtu.be/abc123XYZ_-')` → `{provider:'youtube', embedUrl:'https://www.youtube-nocookie.com/embed/abc123XYZ_-'}`; `watch?v=` también; `https://drive.google.com/file/d/ID/view` → `.../file/d/ID/preview`; `javascript:alert(1)`, `http://youtube.com/...`, `https://evil.com/youtube.com` → `null`. `patientInput` rechaza `"Juan 12.345.678-9"` y `"rodilla juan@x.cl"`, acepta `"Rodilla – post LCA"`. `formatDays([0,1,2,3,4,5,6])==='Diario'`. `treatmentWeek('2026-12-01','2026-12-08')===2`.
- [ ] Implementar; `npm test -w packages/shared` PASS.
- [ ] Commit `feat(shared): validation schemas and display helpers`.

### Task 3: Tema KinePulso y shell del panel

**Files:**
- Create: `apps/web/postcss.config.mjs`, `apps/web/src/app/globals.css` (`@import "tailwindcss"` + `@theme` con tokens), `apps/web/src/components/ui/` (`Button.tsx`, `Card.tsx`, `Badge.tsx`, `Input.tsx`, `Icon.tsx` para Material Symbols, `Chip.tsx`)
- Modify: `apps/web/src/app/layout.tsx` (fuentes, `globals.css`, título "KinePulso"), `apps/web/src/app/(panel)/layout.tsx` (sidebar 240px estilo mockup: marca, ítems con ícono, ítem activo en primary, identidad del profesional abajo con nombre y rol en español), `apps/web/src/app/login/page.tsx`, `apps/web/src/app/sin-acceso/page.tsx`

- [ ] Login y sidebar con los estilos del mockup; `navForRole` sin cambios (mismos tests de Fase 1 pasan). Etiquetas de rol: kinesiologo→"Kinesiólogo/a", coordinador→"Coordinación", jefatura→"Jefatura", admin→"Administración" (función `roleLabel(role)` en `access.ts`, con test).
- [ ] `npm test -w apps/web` y `npm run build -w apps/web` PASS.
- [ ] Commit `feat(web): KinePulso theme and panel shell`.

### Task 4: Biblioteca de ejercicios (`/biblioteca`)

**Files:**
- Create: `apps/web/src/app/(panel)/biblioteca/page.tsx` (reemplaza placeholder), `biblioteca/actions.ts`, `biblioteca/ExerciseForm.tsx`, `biblioteca/ExerciseCard.tsx`, `biblioteca/[id]/page.tsx` (detalle/editar), `apps/web/src/components/MediaPreview.tsx`

**Comportamiento (según mockup de biblioteca):** header + botón "Crear ejercicio"; buscador por nombre o zona; chips de zona (Todos + `BODY_REGIONS`); grilla de cards (badge "Zona · Fase", dosis mono `formatDose`, título, descripción truncada, `execution_hint` al pie, miniatura). Formulario: campos de `exerciseInput`; selector de medio: subir archivo (a Storage, ruta de Global Constraints) | link (validado con `parseVideoLink`) | imagen. `MediaPreview`: iframe con `embedUrl` (atributos `sandbox="allow-scripts allow-same-origin allow-presentation"`, `referrerpolicy="no-referrer"`), `<video>` o `<img>` con URL firmada. Editar solo si `created_by = user` o rol coordinador/admin (botón oculto; RLS lo impone). "Desactivar" pone `active=false` y lo oculta de la grilla. jefatura: solo lectura.
- **Interfaces (Produces):** `createExercise(formData): Promise<{ ok: true; id: string } | { ok: false; errors: Record<string,string> }>`, `updateExercise(id, formData)`, `setExerciseActive(id, active)` en `actions.ts`; validan con `exerciseInput` server-side.
- [ ] Test unitario de la función pura que construye la ruta de Storage y valida mime/tamaño (`storagePathFor(exerciseId, fileName, mime, size)` en `actions.ts` o `lib/storage.ts`): rechaza `application/pdf` y > 50 MB.
- [ ] Implementar; build PASS.
- [ ] Commit `feat(web): exercise library with uploads and video links`.

### Task 5: Pacientes, pauta y QR (`/pacientes`)

**Files:**
- Create: `apps/web/src/app/(panel)/pacientes/page.tsx` (lista), `pacientes/[id]/page.tsx` (ficha), `pacientes/actions.ts`, `pacientes/PatientList.tsx`, `pacientes/PlanBuilder.tsx`, `pacientes/LinkDevice.tsx`, `apps/web/src/lib/deviceToken.ts`
- Test: `apps/web/src/lib/deviceToken.test.ts`

**Comportamiento (según mockup de panel clínico, en dos columnas):** izquierda "Pacientes activos" con contador, buscador "Buscar por código o lesión...", botón "Nuevo paciente" (solo `condition_label`; el código lo pone la BD; mensaje: "Anota este código en la ficha clínica del paciente"). Coordinador/admin ven todos con el tratante a cargo; kinesiólogo los suyos. Derecha, ficha: header código + condición + "Semana N" (`treatmentWeek`) + tratante; sección "Pauta domiciliaria activa" (pauta cuyo rango incluye hoy; si no hay, CTA "Programar pauta" con fechas). `PlanBuilder`: "Añadir ejercicio" → elegir de la biblioteca (buscador), dosificación (prellenada con defaults del ejercicio), días L M X J V S D (chips, default Lun · Mié · Vie), notas; reordenar (`position`) y quitar ítems. Lista de ítems con dosis mono y días. Coordinador/admin: selector "Reasignar tratante". "Dar de alta" pone `active=false`. Métricas de adherencia, cumplimiento semanal y sensaciones: **no** en esta fase (Fase 4) — mostrar tarjeta "Disponible cuando el paciente use la app".
- `LinkDevice`: botón "Vincular celular" → Server Action revoca links previos sin usar, genera token, guarda hash, devuelve token; el cliente muestra el QR (`qrcode` → data URL), el texto "Válido por 7 días, un solo uso" y botón "Cerrar". El token nunca se guarda en el cliente ni en logs.
- **Interfaces:** `generateDeviceToken(): { token: string; hash: string }`, `hashToken(token: string): string` en `deviceToken.ts`; actions `createPatient`, `reassignPatient`, `setPatientActive`, `createPlan`, `addPlanItem`, `updatePlanItem`, `removePlanItem`, `reorderPlanItems`, `createDeviceLink(patientId): Promise<{ ok: true; qrPayload: string; expiresAt: string } | { ok: false; error: string }>`.
- [ ] Tests primero: token base64url de 43 chars; dos tokens distintos; `hashToken` = sha256 hex de 64 chars y determinista; el hash ≠ token.
- [ ] Implementar; tests y build PASS.
- [ ] Commit `feat(web): anonymous patients, plan builder and device QR`.

### Task 6: Usuarios del equipo (`/usuarios`, admin) y `/equipo`

**Files:**
- Create: `apps/web/src/lib/supabase/admin.ts` (`import 'server-only'`; `createAdminClient()` con `SUPABASE_SERVICE_ROLE_KEY`), `apps/web/src/lib/requireRole.ts`, `(panel)/usuarios/page.tsx`, `usuarios/actions.ts`, `(panel)/equipo/page.tsx`
- Test: `apps/web/src/lib/requireRole.test.ts`
- Modify: `.env.example` (+ `SUPABASE_SERVICE_ROLE_KEY=`), `apps/web/package.json` (+ `server-only`)

- **Interfaces:** `requireRole(supabase, allowed: Role[]): Promise<{ userId: string; role: Role }>` — lanza `Error('No autorizado')` si no hay sesión, no hay fila activa o el rol no está permitido. Acciones: `inviteMember({ email, display_name, role })` → `auth.admin.inviteUserByEmail` + insert en `team_members` (con el cliente admin, tras `requireRole(['admin'])`); `updateMember(userId, { role?, active?, display_name? })`. Un admin no puede quitarse a sí mismo el rol admin ni desactivarse (evita quedarse sin admins).
- `/usuarios`: tabla (nombre, correo — dato del profesional, no del paciente, rol, estado), formulario "Invitar profesional", cambiar rol/estado. `/equipo` (coordinador/admin): lista de profesionales con cantidad de pacientes activos a cargo (solo lectura).
- [ ] Tests primero (`requireRole` con un cliente Supabase falso): sin usuario → lanza; rol `kinesiologo` con `['admin']` → lanza; `admin` → devuelve `{userId, role:'admin'}`; fila `active=false` → lanza.
- [ ] Implementar; tests y build PASS (la service key falsa basta para compilar).
- [ ] Commit `feat(web): team user management for admins`.

## Verificación final (líder, no implementer)
- Aplicar 0005 en Supabase con el conector; `get_advisors` security sin WARN nuevos.
- En el panel: crear ejercicio con link de YouTube y otro con video subido; crear paciente → recibe `TRX-0001`; programar pauta con 2 ejercicios; generar QR; invitar un usuario de prueba con rol kinesiólogo y comprobar que no puede editar el ejercicio del admin.

## Fuera de esta fase
App Expo del paciente y canje del QR/PIN (Fase 3), adherencia/alertas/reportes (Fase 4), modo oscuro, publicación.
