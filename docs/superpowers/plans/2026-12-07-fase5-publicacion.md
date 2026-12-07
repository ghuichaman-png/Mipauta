# Fase 5 — Publicación (piloto interno) · Plan

**Objetivo:** dejar el panel listo para Vercel y la app Android lista para compilar con EAS (APK de piloto), con el nombre nuevo **MiPauta**.
**Decisiones del usuario (2026-12-07):** piloto interno primero (tiendas públicas después), Vercel, sin dominio propio (URL `*.vercel.app`), repo privado en GitHub, nombre "MiPauta".

## Reglas para el implementer
- Nunca agregar datos identificatorios del paciente. Nunca leer, imprimir ni commitear `.env`, `.env.local` ni claves.
- **No correr `next build` con el servidor de desarrollo encendido** (corrompe `apps/web/.next`). El líder detuvo el dev server antes de empezar; puedes compilar.
- Commits pequeños por tarea, con `git -c user.name=Claude -c user.email=noreply@anthropic.com commit` y la línea final `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`. Sin push.
- Al terminar cada tarea: `npm test --workspaces --if-present` (o el workspace afectado) y `npm run typecheck` donde exista.

## Tarea 1 — Registro oficial de npm
- `package-lock.json` tiene todos los `resolved` en `https://registry.npmmirror.com/...` (viene del `~/.npmrc` global del usuario; **no tocar el global**).
- Crear `.npmrc` en la raíz: `registry=https://registry.npmjs.org/`.
- Reemplazar en `package-lock.json` el prefijo `https://registry.npmmirror.com/` por `https://registry.npmjs.org/` (las rutas de tarball e `integrity` son idénticas; no regenerar el lock ni cambiar versiones).
- Verificar con `npm ci` (debe pasar la verificación de integridad) y correr todos los tests.

## Tarea 2 — Cambio de nombre KinePulso → MiPauta
Texto visible:
- `apps/web/src/app/layout.tsx` (metadata title `MiPauta`), `components/Sidebar.tsx`, `app/login/page.tsx`, `app/definir-clave/page.tsx` (marca "MiPauta" / "Portal clínico").
- `apps/mobile/app.json` (`name`, textos de permiso de cámara), `src/lib/reminders.ts` (título de la notificación), `apps/mobile/README.md`, comentarios de `theme.ts` y `globals.css` ("Tokens MiPauta (basados en el sistema de diseño de referencia)").
- Buscar cualquier otro "KinePulso" visible en `apps/` (no tocar `docs/referencias-visuales/` ni planes de fases anteriores).
Identificadores:
- `app.json`: `slug: "mipauta"`, `scheme: "mipauta"`, `ios.bundleIdentifier` y `android.package`: `cl.mipauta.paciente`.
- QR: el panel genera `mipauta://vincular?t=<token>` (`apps/web/src/app/(panel)/pacientes/actions.ts`). La Edge Function `supabase/functions/canjear-qr/logic.ts` debe aceptar **ambos** esquemas `kinepulso://` y `mipauta://` (QR vigentes, 7 días). Actualizar el comentario de `apps/mobile/src/lib/device.ts` y los tests de `supabase/tests/canjearLogic.test.ts` (agregar caso `mipauta://`, mantener el de `kinepulso://`, y que `otra-app://vincular` siga rechazado).
- **No cambiar** `deviceEmail` (`@dispositivos.kinepulso.app`): es interno y lo usan los dispositivos ya vinculados.
- Si la app móvil lee el QR con un parser propio, que acepte ambos esquemas también.

## Tarea 3 — Iconos y splash de la app
- Script `apps/mobile/scripts/generate-icons.mjs` (devDependency `sharp` en apps/mobile) que genera desde un SVG inline:
  - `assets/icon.png` 1024×1024 (fondo `#0037B0`, símbolo blanco simple: una marca de verificación ✓ dentro de un trazo tipo "pulso", o el monograma "mP"; sin texto pequeño; sin transparencia).
  - `assets/adaptive-icon.png` 1024×1024 primer plano con transparencia y el símbolo dentro de la zona segura (66%); `backgroundColor` `#0037B0`.
  - `assets/splash-icon.png` 512×512 (símbolo en `#0037B0` sobre transparente).
  - `assets/notification-icon.png` 96×96 blanco sobre transparente (Android).
- Script npm `"icons": "node scripts/generate-icons.mjs"`; commitear los PNG generados.

## Tarea 4 — app.json y eas.json
- `app.json`: `icon`, `android.adaptiveIcon {foregroundImage, backgroundColor}`, `android.versionCode: 1`, `ios.buildNumber: "1"`, `ios.config.usesNonExemptEncryption: false`, plugin `expo-splash-screen` (`image: ./assets/splash-icon.png`, `imageWidth: 200`, `backgroundColor: "#FFFFFF"`; instalar con `npx expo install expo-splash-screen` si falta), `expo-notifications` con `icon: ./assets/notification-icon.png`. No agregar `extra.eas.projectId` ni `owner` (los crea `eas init` del usuario).
- `apps/mobile/eas.json`:
  - `cli`: `{ "version": ">= 16.0.0", "appVersionSource": "remote" }`
  - `build.development`: `developmentClient: true`, `distribution: internal`.
  - `build.preview`: `distribution: internal`, `android.buildType: "apk"`, `channel: "preview"` solo si se usa expo-updates (si no está instalado, omitir channel).
  - `build.production`: `autoIncrement: true`, `android.buildType: "app-bundle"`.
  - `submit.production: {}`.
- Las variables `EXPO_PUBLIC_SUPABASE_URL` y `EXPO_PUBLIC_SUPABASE_ANON_KEY` **no** van en eas.json (se cargan con `eas env:create` por el usuario; documentarlo). Son públicas por diseño (la anon key está protegida por RLS), pero se mantienen fuera del repo.
- Scripts en apps/mobile/package.json: `"build:preview": "eas build -p android --profile preview"`.

## Tarea 5 — Política de privacidad
- Página pública `apps/web/src/app/privacidad/page.tsx` (agregar `/privacidad` a `PUBLIC_PATHS` + test en `authLinks.test.ts`). Server component estático, mismo estilo (Card, tokens).
- Contenido en español, claro, sin promesas legales falsas. Encabezado "Borrador — validar con asesoría legal del centro" visible **solo** si `process.env.NEXT_PUBLIC_PRIVACY_DRAFT !== 'false'`.
  Secciones: quién es responsable (el centro de salud que usa MiPauta, campo a completar "[Nombre del centro]"); qué datos se tratan (código seudónimo TRX, zona/lesión genérica, pauta, registros de cumplimiento, EVA, sensaciones y notas opcionales; del equipo: nombre, correo, rol); qué NO se recolecta (nombre, RUT, teléfono, correo, fotos, ubicación del paciente; no hay publicidad ni rastreo); cámara solo para leer el QR; notificaciones locales; PIN solo en el celular; dónde se almacenan (Supabase, región São Paulo, cifrado en tránsito y reposo); quién accede (tratante, coordinación; jefatura solo agregados); conservación y eliminación (al dar de alta / solicitarlo al tratante); derechos según Ley 19.628 y Ley 21.719 de Chile (acceso, rectificación, supresión, oposición, portabilidad) ejercidos a través del centro; contacto "[correo del centro]"; fecha de actualización.
- Enlaces: en `/login` (pie "Política de privacidad") y en la app móvil en `app/vincular.tsx` (texto pequeño "Privacidad" que abre la URL con `Linking.openURL`). La URL base de la app: `EXPO_PUBLIC_PRIVACY_URL` (agregar a `env.d.ts` y `.env.example` de mobile); si falta, no mostrar el enlace.

## Tarea 6 — Panel listo para producción
- `siteUrl()`: si `process.env.NODE_ENV === 'production'` y falta `NEXT_PUBLIC_SITE_URL`, lanzar `Error('Falta NEXT_PUBLIC_SITE_URL')` en vez de caer a localhost. Tests para ambos casos (stub de env con vitest).
- `next.config.mjs`: `poweredByHeader: false` y `headers()` para todas las rutas: `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy: camera=(), microphone=(), geolocation=()`, `Strict-Transport-Security: max-age=63072000; includeSubDomains`. **No** agregar CSP en esta fase (rompería Next/Supabase sin pruebas).
- Vercel en monorepo: no se necesita `vercel.json`; documentar Root Directory = `apps/web`, Install Command por defecto (Vercel detecta workspaces), Framework Next.js. Verificar que `npm run build -w apps/web` pase limpio desde la raíz.
- Actualizar `/.env.example` con comentarios (qué va en Vercel, que `SUPABASE_SERVICE_ROLE_KEY` solo en Vercel como variable sensible, nunca `NEXT_PUBLIC_`).

## Tarea 7 — Guía de despliegue
`docs/despliegue.md` en español, pasos numerados para el usuario:
1. GitHub: crear repo privado vacío (sin README) → darle la URL al líder.
2. Vercel: importar repo, Root Directory `apps/web`, variables `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` (Sensitive), `NEXT_PUBLIC_SITE_URL=https://<proyecto>.vercel.app`; plan Pro si es uso del centro.
3. Supabase → Authentication → URL Configuration: Site URL = URL de Vercel; Redirect URLs: `https://<proyecto>.vercel.app/definir-clave` (+ mantener localhost para desarrollo). Activar Leaked Password Protection. Revisar plantilla/limite de correos (SMTP propio recomendado para producción).
4. Expo: crear cuenta, `npx eas-cli login`, en `apps/mobile`: `npx eas-cli init`, `npx eas-cli env:create` para las 3 variables EXPO_PUBLIC (entorno preview y production), `npm run build:preview` → enlace de descarga del APK.
5. Piloto: cómo instalar el APK en Android (permitir instalar apps de origen desconocido), cómo actualizar.
6. Antes de tiendas públicas (pendiente): cuentas Google Play / Apple (persona jurídica para salud), ficha, capturas, declaración de datos de salud, URL de privacidad definitiva.

## Verificación (implementer)
- `npm ci` OK, todos los tests y typecheck OK, `npm run build -w apps/web` OK.
- `cd apps/mobile && npx expo config --type public` sin errores y muestra nombre/ids nuevos.
- `npx expo-doctor` (reportar advertencias, no forzar cambios de versiones).
- Reportar: archivos cambiados, commits, cualquier cosa que no se pudo hacer.
