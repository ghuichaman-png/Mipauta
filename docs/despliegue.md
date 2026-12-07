# Guía de despliegue de MiPauta (piloto interno)

Pasos para publicar el panel en Vercel y compilar la app Android (APK) con EAS.
Nunca compartas ni subas a GitHub las claves (`SUPABASE_SERVICE_ROLE_KEY`, archivos `.env`).

## 1. GitHub
1. Crea un repositorio **privado y vacío** (sin README ni .gitignore).
2. Entrega la URL del repositorio al líder del proyecto para subir el código.

## 2. Vercel (panel web)
1. Importa el repositorio en Vercel.
2. Configura el proyecto:
   - Framework: Next.js.
   - **Root Directory**: `apps/web`.
   - Install Command: lo fija `apps/web/vercel.json` (`cd ../.. && npm ci`), porque el predeterminado instala solo `apps/web` y el build falla con "Can't resolve '@/...'". No lo cambies en la interfaz.
3. Variables de entorno (Production y Preview):
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `SUPABASE_SERVICE_ROLE_KEY` — márcala como **Sensitive**; nunca con prefijo `NEXT_PUBLIC_`.
   - `NEXT_PUBLIC_SITE_URL` = `https://<proyecto>.vercel.app` (obligatoria en producción).
   - Opcional: `NEXT_PUBLIC_PRIVACY_DRAFT=false` cuando la política de privacidad esté validada por asesoría legal.
4. Si el uso es del centro (no personal), corresponde el plan Pro de Vercel.
5. Despliega y verifica que `/login` y `/privacidad` carguen.

## 3. Supabase (autenticación)
1. Authentication → URL Configuration:
   - **Site URL**: la URL de Vercel.
   - **Redirect URLs**: `https://<proyecto>.vercel.app/definir-clave` (mantén también la de localhost para desarrollo).
2. Authentication → activa **Leaked Password Protection**.
3. Revisa la plantilla de correos y el límite de envíos; para producción se recomienda configurar un **SMTP propio**.

## 4. Expo / EAS (app Android)
1. Crea una cuenta en https://expo.dev.
2. `npx eas-cli login`
3. En `apps/mobile`: `npx eas-cli init` (crea el proyecto y agrega `extra.eas.projectId` y `owner` a `app.json`; se commitean).
4. Carga las variables públicas con `npx eas-cli env:create`, para los entornos **preview** y **production**:
   - `EXPO_PUBLIC_SUPABASE_URL`
   - `EXPO_PUBLIC_SUPABASE_ANON_KEY`
   - `EXPO_PUBLIC_PRIVACY_URL` = `https://<proyecto>.vercel.app/privacidad`
   
   No van en `eas.json` ni en el repositorio. Nunca cargues aquí la service role key.
5. Compila el APK de piloto: `npm run build:preview` (en `apps/mobile`). Al terminar, EAS entrega un enlace de descarga.

## 5. Piloto
- **Instalar el APK**: abre el enlace de descarga en el celular Android, descarga el archivo y permite "instalar apps de origen desconocido" para el navegador cuando lo pida.
- **Actualizar**: genera un nuevo APK con `npm run build:preview` y reinstálalo encima (la versión se incrementa en EAS; los datos y la vinculación se conservan).
- Los QR emitidos antes del cambio de nombre (`kinepulso://`) siguen siendo válidos hasta su vencimiento (7 días), siempre que la Edge Function `canjear-qr` actualizada esté desplegada.

## 6. Antes de las tiendas públicas (pendiente)
- Cuentas de Google Play y Apple Developer (a nombre de persona jurídica, por tratarse de salud).
- Ficha de la tienda y capturas de pantalla.
- Declaración de datos de salud / seguridad de datos de cada tienda.
- URL de privacidad definitiva (política validada legalmente, sin el encabezado de borrador).
