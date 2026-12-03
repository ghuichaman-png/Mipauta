# Diseño: App de seguimiento de ejercicios domiciliarios (Rehabilitación Traumatológica)

## Contexto
Cada kinesiólogo del equipo entrega indicaciones de ejercicios para el hogar a sus pacientes, pero hoy no existe forma de saber si el paciente las cumple. Se quiere una app donde el profesional asigne pautas de ejercicios (con videos/fotos) y vea la adherencia real del paciente, sin almacenar datos que identifiquen a la persona (para minimizar riesgo frente a la ley de protección de datos).

Carpeta del proyecto vacía (solo `.claude/`): se parte desde cero.

## Decisiones del usuario
- El **paciente registra** él mismo en su celular que hizo los ejercicios.
- Pacientes mayoritariamente con **smartphone**.
- **Sin datos identificatorios**: paciente = código/alias, vinculado por **QR/link + PIN**. Sin nombre, RUT, teléfono ni correo. Sin recordatorios por WhatsApp/SMS.
- **Videos/fotos esenciales** desde el inicio: mezcla de **videos propios subidos** y **links (YouTube/Drive)**.
- **Equipo grande con roles** desde la versión 1.
- Enfoque elegido: **B — App nativa para pacientes + panel web para el equipo**.

## Enfoques considerados
| Enfoque | Trade-off | Estado |
|---|---|---|
| A. PWA + Supabase | Un solo código, sin tiendas; notificaciones débiles en iPhone | Descartado por el usuario |
| **B. App nativa + panel web** | Mejor experiencia y notificaciones; requiere tiendas y ~2 bases de UI | **Elegido** |
| C. No-code (AppSheet/Glide) | Rápido, pero roles/anonimato/privacidad limitados | Descartado |

## Diseño

### Stack (mi propuesta, corregible)
- **App paciente**: React Native con **Expo** (iOS + Android desde un código; push con Expo Notifications; builds con EAS).
- **Panel equipo**: **Next.js** (web, escritorio).
- **Backend**: **Supabase** — Postgres + Row Level Security (permisos por rol en la BD), Auth para el equipo, Storage para videos propios.
- Monorepo (`apps/mobile`, `apps/web`, `packages/shared` con tipos y lógica de adherencia). TypeScript en todo.
- UI en español.

### Roles (equipo)
- **Kinesiólogo**: crea pacientes (código), arma pautas, ve adherencia de *sus* pacientes.
- **Coordinador**: ve y reasigna pacientes de todo el equipo.
- **Jefatura**: reportes agregados del servicio (adherencia global, por kine, por tipo de lesión); solo lectura.
- **Admin**: gestiona usuarios del equipo y la biblioteca.

### Paciente (anónimo)
- El kine crea el paciente con alias/código autogenerado (ej. `TRX-0142`) + región/lesión genérica (ej. "rodilla – post LCA"), sin datos personales.
- Se genera un **QR de vinculación** de un solo uso + **PIN de 4–6 dígitos**. El paciente descarga la app, escanea el QR, fija el PIN → el dispositivo queda vinculado (token de sesión anónimo).
- Si cambia de celular: el kine regenera el QR.
- La relación código ↔ persona vive solo en la ficha clínica del centro, nunca en la app.

### Flujo paciente (app)
1. Pantalla "Hoy": ejercicios del día con video/foto, series, repeticiones, indicaciones.
2. Marca cada ejercicio "hecho" / "no pude"; opcional: dolor 0–10 y dificultad; comentario corto.
3. Historial simple con racha/porcentaje de la semana.
4. Recordatorio push a la hora que elija.

### Flujo kine (panel web)
1. Biblioteca de ejercicios: nombre, descripción, región corporal, video subido o link, imagen.
2. Pauta: seleccionar ejercicios, dosificación (series/reps/tiempo), frecuencia (días/semana o días específicos), fecha inicio/fin.
3. Vista paciente: % adherencia, calendario de cumplimiento, evolución de dolor, alertas (ej. 3 días sin registro o dolor ≥7).

### Modelo de datos (núcleo)
`team_members(role)`, `patients(code, condition_label, owner_id, active)`, `device_links(patient_id, qr_token, pin_hash, expires)`, `exercises(title, body_region, media_type, media_url/storage_path)`, `plans(patient_id, start, end)`, `plan_items(plan_id, exercise_id, sets, reps, duration, schedule)`, `completions(plan_item_id, date, status, pain, difficulty, note)`, `audit_log`.

**Adherencia** = sesiones marcadas "hecho" ÷ sesiones programadas en el período (lógica en `packages/shared`, con tests).

### Privacidad y seguridad
- Cero datos identificatorios del paciente en BD; el campo de comentario advierte no escribir nombres.
- RLS: un kine solo accede a sus pacientes; coordinador/jefatura según rol; el dispositivo del paciente solo a su propia pauta y registros.
- PIN con hash; QR de un solo uso con expiración; rate limiting en vinculación.
- Supabase en región cercana; videos propios: consentimiento de quien aparece.
- Nota honesta: datos seudonimizados reducen mucho el riesgo, pero siguen siendo datos de salud — conviene validar con quien vea temas legales/compliance del centro.

### No-objetivos (v1)
Integración con ficha clínica, telemedicina/chat, mensajería WhatsApp/SMS, IA de corrección de movimiento.

### Llamadas que hice yo (revisar)
- Expo + Next.js + Supabase como stack.
- Rol "admin" adicional y alertas por inactividad/dolor alto.
- Definición de adherencia y umbrales de alerta (configurables más adelante).

## Entrega por fases (todas parte de la v1 "todo el equipo con roles")
1. **Fundaciones**: monorepo, esquema Supabase + RLS + migraciones, lógica de adherencia con tests, auth del equipo y roles en panel web.
2. **Biblioteca y pautas**: CRUD de ejercicios (subida a Storage + links), constructor de pautas, creación de paciente anónimo y QR/PIN.
3. **App paciente**: vinculación por QR, pantalla "Hoy", registro de cumplimiento, historial, push.
4. **Seguimiento y reportes**: vista de adherencia por paciente, alertas, dashboard de jefatura/coordinador.
5. **Publicación**: builds EAS, fichas App Store / Google Play (políticas de apps de salud), deploy del panel.

Siguiente paso tras aprobar este diseño: plan detallado de la Fase 1 (skill writing-plans) → implementer (Sonnet) → revisión de calidad/seguridad/tests.

## Verificación
- Tests unitarios de la lógica de adherencia y programación de sesiones.
- Tests de políticas RLS (un kine no puede leer pacientes de otro; el dispositivo solo ve su pauta).
- Prueba end-to-end manual: kine crea ejercicio y pauta → genera QR → app en simulador Expo vincula → marca ejercicios → panel muestra % adherencia correcto.
