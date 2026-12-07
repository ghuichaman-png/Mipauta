# Fase 3 — App del paciente (Expo): Implementation Plan

> **For agentic workers:** Ejecuta tarea por tarea con TDD donde haya lógica. Steps con checkbox (`- [ ]`). Lee el spec y las referencias visuales.

**Goal:** App móvil anónima para el paciente: vincula el celular escaneando el QR del kine, protege la app con un PIN local, muestra la pauta del día con video, registra cumplimiento + EVA + sensaciones, muestra su progreso y le recuerda diariamente.

**Architecture:**
- **Identidad del dispositivo sin datos personales:** una Edge Function `canjear-qr` (service role) valida el token del QR, crea un usuario Auth técnico del dispositivo (`dispositivo-<uuid>@dispositivos.kinepulso.app`, contraseña aleatoria de 32 bytes, `email_confirm: true`, sin correo enviado), lo asocia al paciente en la tabla nueva `patient_devices`, marca el QR como usado y devuelve esas credenciales. La app las guarda en SecureStore e inicia sesión con ellas. Así no dependemos de habilitar registros/anónimos en Auth (los registros siguen cerrados).
- **RLS de paciente:** helper `private.my_patient_id()` → el paciente solo lee su paciente activo, sus pautas, ítems, los ejercicios de su pauta, los medios de esos ejercicios, y crea/edita sus registros dentro de una ventana de fechas.
- **PIN:** solo local (hash en SecureStore). Protege si otra persona toma el celular; el servidor nunca lo conoce. `device_links.pin_hash` queda sin uso.
- **Lógica pura** (racha, EVA semanal, ítems del día) en `packages/shared` con tests; la app la consume.

**Tech Stack:** Expo SDK más reciente estable (React Native, TypeScript, `expo-router`), `@supabase/supabase-js`, `expo-secure-store`, `expo-camera` (lector QR), `expo-notifications` (recordatorio **local** diario, sin servidor de push), `expo-video`, `react-native-webview` (YouTube/Drive), `expo-crypto` (hash del PIN), `@expo-google-fonts/{manrope,instrument-sans,fira-code}`, `@expo/vector-icons` (MaterialIcons). Edge Function en Deno (`supabase/functions/canjear-qr`).

**Spec:** `docs/superpowers/specs/2026-12-03-seguimiento-ejercicios-design.md`
**Referencias visuales:** `docs/referencias-visuales/stitch_home_rehab_tracker/` → `mi_rutina_hoy_paciente`, `detalle_de_ejercicio_paciente`, `mi_progreso_paciente` (+ `kinepulso_design_system.md`). Mockups = guía de layout/textos/tokens; no copiar datos de ejemplo.

## Global Constraints
- **Anonimato:** la app nunca pide ni muestra nombre, RUT, teléfono, correo o foto del paciente. Saludo: "Hola" (sin nombre). Encabezado de pauta: `condition_label · Semana N · Tratante: <display_name del kine>` (el nombre del profesional sí se muestra, como en el mockup).
- Ventana de registro del paciente: `session_date` entre `hoy-7` y `hoy` (zona `America/Santiago`), dentro del rango de la pauta y solo en días programados del ítem.
- Sensaciones permitidas (chips del mockup): `sin_dolor`, `tirantez_leve`, `fatiga_muscular`, `molestia_articular`, `inestabilidad` — etiquetas "Sin dolor", "Tirantez leve", "Fatiga muscular", "Molestia articular", "Inestabilidad". EVA 0–10 (botones 0..10). Nota ≤ 280 con aviso "No escribas nombres ni datos personales".
- Alerta en la app si EVA ≥ 7: "Si el dolor es intenso, detén el ejercicio y avisa a tu tratante".
- Token del QR: el payload es `kinepulso://vincular?t=<token>`; aceptar también el token pegado a mano (campo de respaldo).
- Credenciales del dispositivo y hash del PIN solo en `expo-secure-store`; nunca en AsyncStorage ni logs. PIN de 4 a 6 dígitos; 5 intentos fallidos → espera de 60 s.
- Recordatorio: notificación local diaria a la hora elegida (default 19:00), texto "Es hora de tu pauta de ejercicios" (sin datos clínicos en la notificación).
- Tokens KinePulso (colores claros, tipografías, radios) en `apps/mobile/src/theme.ts`. Cifras en Fira Code. Mobile 390px, una columna, bottom nav: Hoy, Progreso, Pauta.
- Terminología: *pauta*, *tratante*, *sensación*, *escala EVA*. Español. Sentence case.

## Review Focus
1. QR vencido, ya usado, revocado o token inventado → la función responde 400 genérico "Código inválido o vencido" sin revelar cuál caso; no crea usuario (Task 1/2).
2. Paciente A intentando leer pautas/registros del paciente B, o registrar en fecha futura / hace 30 días / día no programado → rechazado por RLS (Task 1).
3. Kine genera QR nuevo y el paciente lo canjea en otro celular → el dispositivo anterior pierde acceso (su `patient_devices.active=false`) (Task 1/2).
4. Paciente dado de alta (`patients.active=false`) → la app ya no ve su pauta y muestra "Tu pauta terminó, consulta a tu tratante" (Task 1/5).
5. Doble toque en "Completar ejercicio" o registro repetido del mismo día → una sola fila (upsert por `plan_item_id, session_date`) (Task 5).

---

### Task 1: Migración 0006 (dispositivos + RLS de paciente) y tests

**Files:** Create `supabase/migrations/0006_fase3_paciente.sql`; Modify `supabase/tests/rls.test.ts`.

**Cambios:**
- `patient_devices(user_id uuid pk references auth.users on delete cascade, patient_id uuid not null references patients, active bool not null default true, linked_at timestamptz default now())`. RLS: select propio (`user_id = auth.uid()`); select para dueño/coord/admin del paciente vía `private.can_write_patient`. Sin insert/update para `authenticated` (solo la Edge Function con service role).
- `completions`: + `sensations text[]` con check de valores permitidos (Global Constraints); + `updated_at timestamptz default now()`.
- `private.my_patient_id() returns uuid` security definer: `patient_id` del dispositivo activo de `auth.uid()` cuyo paciente esté `active`.
- `private.today_cl() returns date`: `(now() at time zone 'America/Santiago')::date`.
- Políticas nuevas (se suman a las del equipo):
  - `patients` select: `id = private.my_patient_id()`.
  - `plans` select: `patient_id = private.my_patient_id()`.
  - `plan_items` select: plan del paciente.
  - `exercises` select: existe `plan_item` de una pauta del paciente con ese `exercise_id`.
  - `team_members` select: el kine dueño del paciente del dispositivo (solo para mostrar su `display_name`): `user_id = (select owner_id from patients where id = private.my_patient_id())`.
  - `completions` select/insert/update: ítem de una pauta del paciente; insert/update además `session_date between private.today_cl() - 7 and private.today_cl()` y dentro de `start_date..end_date` del plan. (El chequeo "día programado" se hace en la app y en el test de Task 2; no en RLS.)
  - Storage (dentro del `do $$ ... if exists storage`): select en `exercise-media` si `name` = `storage_path` de un ejercicio de la pauta del paciente.
- Grants como 0003 (incluida `patient_devices`; nada para `anon`).

- [ ] Tests primero (seed: paciente P1 de kineA con pauta 2026-12-01..2026-12-31 con 1 ítem; paciente P2 de kineB; dispositivo D1→P1, D2→P2; usar `set_config` de `request.jwt.claim.sub`). Fijar "hoy" sobreescribiendo `private.today_cl()` en el test con `create or replace` que devuelva `'2026-12-10'`:
  - D1 ve P1 (1 fila), su pauta, su ítem y el ejercicio; ve 0 de P2.
  - D1 no ve otros ejercicios de la biblioteca que no estén en su pauta.
  - D1 inserta completion `2026-12-10` → ok; `2026-12-11` → error; `2026-12-01` (fuera de ventana de 7 días) → error; para ítem de P2 → error.
  - D1 inserta dos veces el mismo ítem+fecha → la segunda viola unique (la app usa upsert).
  - `sensations = '{inventada}'` → viola check.
  - D1 con `patient_devices.active=false` → ve 0 en todo. P1 con `active=false` → D1 ve 0.
  - D1 ve el `display_name` de kineA y 0 filas de otros team_members.
  - D1 no puede insertar en `patient_devices` ni en `device_links`.
  - Los 29 tests previos siguen pasando.
- [ ] Migración; `npm test -w @app/db-tests` PASS. Commit `feat(db): patient devices and patient RLS`.

### Task 2: Edge Function `canjear-qr`

**Files:** Create `supabase/functions/canjear-qr/index.ts` (Deno, `Deno.serve`), `supabase/functions/canjear-qr/logic.ts` (puro, sin APIs de Deno ni imports remotos), Test `supabase/tests/canjearLogic.test.ts` (vitest importa `logic.ts`).

**Interfaces:**
```ts
// logic.ts
export type LinkRow = { id: string; patient_id: string; expires_at: string | null; used_at: string | null; revoked_at: string | null };
export function linkIsRedeemable(link: LinkRow | null, now: Date): boolean;
export function parseToken(input: unknown): string | null; // acepta token o payload "kinepulso://vincular?t=..."; base64url 43 chars
export function deviceEmail(id: string): string;          // `dispositivo-${id}@dispositivos.kinepulso.app`
```
**index.ts:** `POST` JSON `{ token }`; CORS para la app; hash sha256 hex con `crypto.subtle` (igual que `hashToken` del panel); busca `device_links` por hash con cliente service role (`SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` del entorno de la función); si no canjeable → 400 `{ error: 'Código inválido o vencido' }`. Si ok: marca `used_at` con `update ... where id=? and used_at is null` y verifica 1 fila afectada (evita doble canje concurrente) → crea usuario Auth (`admin.createUser`) → desactiva `patient_devices` previos del paciente → inserta el nuevo → responde `{ email, password }`. Si falla después de crear el usuario, lo borra. `verify_jwt: false` (el paciente aún no tiene sesión); la seguridad es el token de 256 bits.
- [ ] Tests primero de `logic.ts`: vencido, usado, revocado, null → false; vigente → true; `parseToken` acepta payload completo y token solo, rechaza `kinepulso://vincular?t=corto`, `javascript:`, objetos y vacíos.
- [ ] Implementar; tests PASS. Commit `feat(fn): canjear-qr edge function`.

### Task 3: Lógica del paciente en `packages/shared`

**Files:** Create `packages/shared/src/patientProgress.ts` + test; Modify `index.ts`.
**Interfaces:**
```ts
export const SENSATIONS: readonly { value: Sensation; label: string }[];
export type Sensation = 'sin_dolor' | 'tirantez_leve' | 'fatiga_muscular' | 'molestia_articular' | 'inestabilidad';
export function itemsForDate<T extends PlanItem>(items: T[], date: string): T[];       // según schedule
export function currentStreak(items: PlanItem[], completions: Completion[], today: string, start: string): { current: number; best: number }; // días programados consecutivos con todos sus ítems 'hecho'; días sin programación no cortan la racha; hoy incompleto no corta
export function weeklyPainAverages(completions: Completion[], start: string, today: string): { week: number; average: number | null }[]; // semanas 1..N desde start, promedio EVA 1 decimal
export function weekStatus(items: PlanItem[], completions: Completion[], weekStartMonday: string, today: string): { date: string; state: 'hecho' | 'parcial' | 'pendiente' | 'omitido' | 'descanso' }[];
```
- [ ] Tests primero con casos concretos (incluye: día de descanso no corta racha; EVA null ignorado; semana sin registros → `average: null`; día pasado sin registro → `omitido`, futuro → `pendiente`).
- [ ] Implementar; PASS. Commit `feat(shared): patient progress helpers`.

### Task 4: App Expo — base, vinculación y PIN

**Files:** Create `apps/mobile/` (create-expo-app con plantilla TS + expo-router; `app.json` con `name: "KinePulso"`, `scheme: "kinepulso"`, permisos de cámara y notificaciones con textos en español), `src/theme.ts`, `src/lib/supabase.ts` (cliente con storage SecureStore-adapter para la sesión), `src/lib/device.ts` (`redeemQr(tokenOrPayload)`, `ensureSession()`, `unlinkDevice()`), `src/lib/pin.ts` (`setPin`, `verifyPin` con hash `expo-crypto` SHA-256 + sal aleatoria, contador de intentos), `app/vincular.tsx`, `app/crear-pin.tsx`, `app/desbloquear.tsx`, `app/_layout.tsx` (gate: sin credenciales → vincular; con credenciales y app recién abierta → desbloquear), `src/components/ui/*`.
- `EXPO_PUBLIC_SUPABASE_URL` y `EXPO_PUBLIC_SUPABASE_ANON_KEY` en `apps/mobile/.env` (git-ignored) + `.env.example`.
- **Monorepo:** asegúrate de que Metro resuelva `@app/shared` y que React/React Native no queden duplicados con `apps/web` (React 19.x). Si hay conflicto de versiones, usa la versión de React que exige el SDK de Expo y `overrides`/`nohoist` según corresponda; documenta la solución en `README.md`.
- Pantalla vincular: botón "Escanear código" (expo-camera, `barcodeScannerSettings: ['qr']`) + "Ingresar código manualmente". Errores: "Código inválido o vencido. Pide uno nuevo a tu tratante."
- [ ] Tests (jest-expo o vitest para `pin.ts` con SecureStore mockeado): PIN de 3 dígitos rechazado; verify correcto/incorrecto; 5 fallos → bloqueado 60 s.
- [ ] `npx tsc --noEmit` en `apps/mobile` PASS; `npx expo export --platform android` compila. Commit `feat(mobile): app shell, QR linking and PIN`.

### Task 5: App Expo — Hoy, Detalle, Progreso, Pauta, recordatorio

**Files:** `app/(tabs)/_layout.tsx` (Hoy, Progreso, Pauta), `app/(tabs)/index.tsx` (Hoy), `app/(tabs)/progreso.tsx`, `app/(tabs)/pauta.tsx` (pauta completa + ajustes: hora del recordatorio, "Desvincular este celular"), `app/ejercicio/[itemId].tsx`, `src/lib/queries.ts`, `src/lib/reminders.ts`, `src/components/{EvaScale,SensationChips,ExerciseCard,MediaPlayer,SeriesCounter,HoldTimer}.tsx`.
- **Hoy** (mockup `mi_rutina_hoy_paciente`): fecha "Lunes, 7 dic", "Hola", badge racha; tarjeta "Tu pauta de hoy" `n / m hechos` con barra; lista con estados Hecho/Siguiente/Pendiente; el "Siguiente" se expande con EVA, sensaciones, nota y "Guardar sensación"; botón secundario "No pude hacerlo". Día sin ejercicios → "Hoy es día de descanso". Sin pauta vigente o paciente inactivo → mensaje de Review Focus 4.
- **Detalle** (mockup `detalle_de_ejercicio_paciente`): "Ejercicio i de m", dosis (`formatDose`), días (`formatDays`), `MediaPlayer` (link → WebView con `embedUrl` de `parseVideoLink`; subido → URL firmada 1 h con `expo-video`/`Image`), contador de series, temporizador de pausa (`hold_seconds`), "Indicaciones de <tratante>" (= `instructions` + `notes` del ítem), aviso "Detente si el dolor supera EVA 5", registro EVA y "Completar ejercicio".
- Guardado: `upsert` en `completions` con `onConflict: 'plan_item_id,session_date'`; botón deshabilitado mientras guarda.
- **Progreso** (mockup `mi_progreso_paciente`): "Semana N de M", racha actual/mejor, adherencia 14 días (`adherence`), "Esta semana" (`weekStatus`), "Evolución dolor EVA" (barras simples con `weeklyPainAverages`, sin librería de gráficos).
- **Recordatorio:** pedir permiso tras crear el PIN; programar notificación local diaria; reprogramar al cambiar la hora.
- [ ] `tsc` y `expo export` PASS; tests de Task 3 cubren la lógica. Commit `feat(mobile): today, exercise detail, progress and reminders`.

## Verificación (líder)
- Aplicar 0006 y desplegar `canjear-qr` con el conector; advisors sin WARN nuevos salvo los ya conocidos.
- Probar con Expo Go en el celular del usuario: generar QR en el panel para TRX-0001 → escanear → PIN → ver la sentadilla hoy (lun/mié/vie) → registrar EVA → ver el registro en la BD y en el panel. Generar otro QR y canjearlo → el primer dispositivo pierde acceso.

## Fuera de esta fase
Panel de adherencia/alertas/reportes (Fase 4), push remotas, offline, publicación en tiendas (Fase 5).
