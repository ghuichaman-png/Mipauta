# Fase 4 — Adherencia, alertas y reportes en el panel: Implementation Plan

> **For agentic workers:** Ejecuta tarea por tarea con TDD. Steps con checkbox (`- [ ]`). Lee el spec y las referencias visuales.

**Goal:** Que el equipo vea en el panel lo que registran los pacientes: métricas de adherencia y dolor en la ficha y en la lista, una bandeja de alertas (dolor alto y días sin registro) que se pueden marcar como revisadas, y reportes agregados del servicio para jefatura/coordinación/admin.

**Architecture:** Todo el cálculo es **lógica pura en `packages/shared`** (con tests), alimentada por consultas del panel con el cliente del usuario (RLS decide qué pacientes ve cada rol). Única tabla nueva: `alert_reviews` (migración 0007) para persistir "Marcar revisada". Sin librerías de gráficos: barras con CSS, siguiendo el skill/guía `dataviz` si está disponible.

**Tech Stack:** el de Fases 1–3 (Next 15, Tailwind v4 tema KinePulso, Supabase, vitest, PGlite).

**Spec:** `docs/superpowers/specs/2026-12-03-seguimiento-ejercicios-design.md`
**Referencias visuales:** `docs/referencias-visuales/stitch_home_rehab_tracker/panel_cl_nico_pautas_y_adherencia/code.html` (métricas, cumplimiento semanal, sensaciones recientes, badges en la lista) y `alertas_de_dolor_eva_profesional/code.html` (bandeja). Tomar layout/textos; anonimato por sobre el mockup (código TRX + condición, nunca nombre/foto).

## Global Constraints
- Zona horaria `America/Santiago` para "hoy" (reusar `todayISO` de `apps/web/src/lib/dates.ts`).
- **Adherencia real** = `adherence()` existente sobre los **últimos 14 días** (o desde el inicio de la pauta si es más reciente) hasta hoy inclusive. Formato: `86%` + "12 de 14 sesiones". Sin sesiones programadas → "—".
- Niveles de adherencia (badge): ≥ 80% "Adherencia óptima" (success), 50–79% "Adherencia media" (warning), < 50% "Adherencia baja" (error).
- **Alerta de dolor:** cada `completion` con `pain >= 6` en los últimos 14 días. Etiqueta: EVA 6 → "Molestia alta", EVA ≥ 7 → "Dolor agudo". Clave de la alerta: `dolor:<completion_id>`.
- **Alerta sin registro:** paciente activo con dispositivo activo y pauta vigente, cuya **última sesión programada ya pasada** (antes de hoy) no tiene registro **y** su último registro (o su vinculación si nunca registró) fue hace más de 48 h. Etiqueta "48h sin registro" / "72h sin registro" / "N días sin registro". Clave: `sin_registro:<patient_id>:<fecha del último registro o 'nunca'>` (cuando el paciente vuelve a registrar, una nueva ausencia genera una alerta nueva).
- Paciente sin celular vinculado → badge neutro "Sin vincular" (no es alerta).
- Alertas visibles para kinesiólogo (sus pacientes), coordinador y admin. Jefatura no ve la bandeja; ve solo reportes agregados.
- Reportes: jefatura, coordinador y admin (ajustar `access.ts`; coordinador gana acceso a `/reportes`).
- Cifras en Fira Code `tabular-nums`. Terminología: *adherencia real*, *sensación*, *escala EVA*, *tratante*.
- No mostrar el texto de la nota del paciente fuera de la ficha y la bandeja (en reportes no aparecen notas).

## Review Focus
1. Kine viendo alertas o métricas de pacientes de otro kine → no aparecen (lo garantiza RLS; test de `alert_reviews` en Task 1 + chequeo manual).
2. Jefatura intentando marcar una alerta como revisada o leer notas → rechazado (Task 1) / no se muestran (Task 4).
3. Paciente con pauta que empezó hace 3 días → adherencia calculada sobre 3 días, no 14 (Task 2).
4. Día de descanso o fin de semana sin sesiones programadas → no dispara "sin registro" (Task 2).
5. La misma alerta revisada no reaparece tras recargar; una nueva ausencia posterior sí genera alerta nueva (Task 2 + Task 4).

---

### Task 1: Migración 0007 `alert_reviews` + tests de BD

**Files:** Create `supabase/migrations/0007_alert_reviews.sql`; Modify `supabase/tests/rls.test.ts`.
- `alert_reviews(id uuid pk default gen_random_uuid(), patient_id uuid not null references patients, alert_key text not null, reviewed_by uuid not null references team_members, reviewed_at timestamptz not null default now(), unique (alert_key))`.
- RLS: select si `private.can_read_patient(patient_id)` **y** rol ≠ jefatura (`private.is_role(array['kinesiologo','coordinador','admin'])`); insert si `private.can_write_patient(patient_id)` y `reviewed_by = auth.uid()`; sin update/delete. Grants como 0003 (nada para anon). Los dispositivos de paciente no ven nada.
- [ ] Tests primero: kineA marca alerta de su paciente → ok; kineA sobre paciente de kineB → error; jefatura insert → error y select → 0; `reviewed_by` distinto de quien inserta → error; misma `alert_key` dos veces → unique; dispositivo de paciente select → 0.
- [ ] Migración; `npm test -w @app/db-tests` PASS (incluye los 51 previos). Commit `feat(db): alert reviews`.

### Task 2: Lógica pura de métricas y alertas (`packages/shared`)

**Files:** Create `packages/shared/src/clinical.ts` + `clinical.test.ts`; Modify `index.ts`.
**Interfaces:**
```ts
export type AdherenceLevel = 'optima' | 'media' | 'baja' | null;
export function adherenceWindow(planStart: string, planEnd: string, today: string, days?: number /*14*/): { start: string; end: string } | null; // null si la pauta aún no empieza
export function adherenceLevel(rate: number | null): AdherenceLevel;
export function painAverage(completions: Completion[], start: string, end: string): number | null; // 1 decimal
export type ClinicalAlert =
  | { kind: 'dolor'; key: string; patientId: string; completionId: string; planItemId: string; date: string; pain: number; severity: 'alta' | 'aguda'; note: string | null; sensations: string[] }
  | { kind: 'sin_registro'; key: string; patientId: string; lastActivity: string /*ISO*/ ; hoursWithout: number };
export interface PatientClinicalInput {
  patientId: string; active: boolean; deviceLinkedAt: string | null /*ISO, null = sin vincular*/;
  plan: { start: string; end: string; items: PlanItem[] } | null;
  completions: (Completion & { id: string; createdAt: string; note: string | null; sensations: string[] })[];
}
export function patientAlerts(input: PatientClinicalInput, now: Date, today: string): ClinicalAlert[]; // reglas de Global Constraints
export function patientSummary(input: PatientClinicalInput, today: string): {
  adherence: { scheduled: number; done: number; rate: number | null; level: AdherenceLevel };
  painAvg14: number | null; streak: { current: number; best: number }; linked: boolean;
};
export function formatHoursWithout(h: number): string; // 48 -> "48h sin registro", 72 -> "72h sin registro", 100 -> "4 días sin registro"
```
- [ ] Tests primero con fechas fijas (hoy `2026-12-10`, pauta L-M-V desde `2026-12-01`), incluyendo Review Focus 3, 4 y 5: pauta de 3 días; sábado/domingo no disparan; EVA 6 → `alta`, 8 → `aguda`, 5 → nada; registro de hace 15 días no genera alerta de dolor; nunca registró y vinculado hace 72 h con sesión pasada → `sin_registro` con clave `...:nunca`; tras un registro nuevo la clave cambia; sin vincular → sin alerta y `linked:false`; paciente inactivo → sin alertas.
- [ ] Implementar reutilizando `adherence`, `scheduledDates`, `currentStreak`. PASS. Commit `feat(shared): clinical metrics and alert rules`.

### Task 3: Ficha y lista de pacientes con métricas

**Files:** Create `apps/web/src/lib/clinicalData.ts` (carga para un conjunto de pacientes: pauta vigente + ítems, completions de los últimos 28 días, `patient_devices` activo, `alert_reviews`; arma `PatientClinicalInput[]`; una consulta por tabla con `in(...)`, no N+1), `apps/web/src/components/clinical/{MetricCard,WeeklyCompliance,RecentSensations,AdherenceBadge}.tsx`; Modify `(panel)/pacientes/[id]/page.tsx` (reemplaza la tarjeta "Disponible cuando el paciente use la app"), `pacientes/PatientList.tsx`, `pacientes/page.tsx`/`loaders.ts`.
- **Ficha** (mockup panel clínico): tres tarjetas — "Adherencia real (14d)" `86%` + "12 de 14 sesiones"; "Racha de constancia" `5 días` (mejor marca); "Dolor promedio (EVA)" `2.4`. "Cumplimiento semanal" de la semana actual L–D con `weekStatus` (Completado / Hoy / Programado / Omitido / Descanso, con leyenda). En la lista de la pauta, badge por ítem "Hecho hoy" / "Pendiente hoy" (solo si está programado hoy). "Sensaciones recientes": últimos 10 registros (fecha y hora, badge "EVA n · etiqueta", ejercicio, chips de sensación, nota entre comillas). Paciente sin vincular → tarjeta "Aún no vincula su celular" con botón "Vincular celular".
- **Lista**: en cada card, % adherencia (mono) + badge de estado con prioridad: alerta de dolor abierta ("EVA n") > sin registro abierta ("48h sin registro") > "Sin vincular" > "Al día" + racha si > 0.
- [ ] Test de `clinicalData` en la parte pura (función `buildClinicalInputs(rows...)` que arma los inputs desde filas planas) con un caso de 2 pacientes.
- [ ] Build PASS. Commit `feat(web): patient adherence metrics and recent sensations`.

### Task 4: Bandeja de alertas (`/alertas`)

**Files:** Create `(panel)/alertas/page.tsx`, `alertas/actions.ts` (`markAlertReviewed(patientId, alertKey)`), `alertas/AlertCard.tsx`; Modify `lib/access.ts` (+ ruta `/alertas` para kinesiologo, coordinador, admin; coordinador también en `/reportes`) y su test, `components/Sidebar.tsx` (badge numérico con alertas abiertas, calculado en el layout del panel solo para roles con acceso).
- Mockup bandeja: título "Bandeja de alertas EVA y adherencia"; chips de filtro con contadores "Todas (n)", "Dolor EVA ≥ 6 (n)", "Sin registro > 48h (n)" (por query param `?tipo=`); toggle "Ver revisadas". Card: ícono de paciente genérico + código TRX, condición · semana · hora, badge ("EVA 7 · Dolor agudo" / "72h sin registro"), ejercicio afectado y nota/sensaciones (solo alertas de dolor), acciones "Abrir ficha" (→ `/pacientes/<id>`), "Ajustar carga" (solo dolor → `/pacientes/<id>#pauta`), "Marcar revisada" (Server Action; valida `alertKey` con regex `^(dolor|sin_registro):` y que la alerta exista hoy para ese paciente recalculándola; luego insert en `alert_reviews`; revalida). Orden: dolor agudo primero, luego por fecha desc. Vacía → "Sin alertas pendientes".
- [ ] Tests: `access.test.ts` actualizado (jefatura no entra a `/alertas`; coordinador sí a `/reportes`); test puro de `sortAlerts`/`filterAlerts` si se extraen a `lib/alerts.ts`.
- [ ] Build PASS. Commit `feat(web): clinical alerts inbox`.

### Task 5: Reportes (`/reportes`)

**Files:** Create `(panel)/reportes/page.tsx` (reemplaza placeholder), `lib/reports.ts` (puro: `buildReport(inputs, ownersById, today, weeks)`) + `reports.test.ts`, `reportes/export/route.ts` (CSV), componentes de barras simples.
- Selector de período: "Últimas 4 semanas" (default) / "Últimas 12 semanas".
- KPIs: pacientes activos; % vinculados; adherencia real promedio (ponderada por sesiones programadas); % de pacientes con adherencia óptima; EVA promedio; alertas abiertas (sin mostrar notas).
- "Adherencia semanal del servicio": barras por semana del período.
- Tabla "Por tratante": tratante, pacientes activos, adherencia, EVA promedio, alertas abiertas.
- Tabla "Por zona": zona = `body_region` más frecuente entre los ejercicios de la pauta vigente del paciente ("Sin pauta" si no hay); mismas columnas sin tratante.
- Botón "Descargar CSV" (route handler con la sesión del usuario, mismo cálculo, separador `;`, UTF-8 con BOM para Excel; columnas: código paciente, zona, tratante, adherencia %, sesiones hechas, programadas, EVA promedio, vinculado). Solo jefatura/coordinador/admin (verificar con `requireRole`). Sin notas ni sensaciones en el CSV.
- [ ] Tests primero de `buildReport`: promedio ponderado (paciente con 10 sesiones pesa más que uno con 2), paciente sin sesiones excluido del promedio, agrupación por tratante y zona, semanas correctas.
- [ ] Build PASS. Commit `feat(web): service reports with CSV export`.

## Verificación (líder)
- Aplicar 0007 con el conector; advisors sin WARN nuevos.
- En el panel como Gerson: ficha de TRX-0002 muestra adherencia y la sensación del 7 dic (EVA 5, fatiga muscular, nota). Crear un registro de prueba EVA 7 → aparece en `/alertas`, "Marcar revisada" lo saca y no vuelve al recargar. Como admin: `/reportes` con KPIs y CSV descargable.

## Fuera de esta fase
Notificaciones al kine (correo/push) por alertas, modo oscuro, publicación (Fase 5).
