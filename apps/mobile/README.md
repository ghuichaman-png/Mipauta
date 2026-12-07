# KinePulso — app del paciente (Expo)

App móvil anónima: el paciente vincula su celular con el QR del tratante, protege la app con un PIN local,
registra su pauta del día y ve su progreso. No pide ni muestra nombre, RUT, teléfono, correo ni foto.

## Probar con Expo Go

1. `cp .env.example .env` y completa `EXPO_PUBLIC_SUPABASE_URL` y `EXPO_PUBLIC_SUPABASE_ANON_KEY`
   (solo clave pública; nunca la service role).
2. Desde la raíz del repo: `npm install`, luego `npm run start -w @app/mobile`
   (o `cd apps/mobile && npx expo start`). Escanea el QR de la terminal con Expo Go (Android) o la cámara (iOS).
3. Requiere **Expo Go para SDK 58** (versión más reciente de la tienda) y el celular en la misma red que el computador
   (o `npx expo start --tunnel`).

## Monorepo: React sin duplicados

React Native 0.88 (Expo SDK 58) valida que `react` sea **exactamente** `19.3.0`. Para tener una sola copia
de React en todo el monorepo (la hoisteada en la raíz) y que `apps/web` use la misma versión:

- `apps/web` fija `react` / `react-dom` en `19.3.0` (sin `^`).
- El `package.json` raíz declara `overrides` para `react` y `react-dom` en `19.3.0`.

Si actualizas el SDK de Expo, revisa qué versión de React pide (`node_modules/expo/bundledNativeModules.json`)
y actualiza estos tres lugares a la vez. Metro (SDK 52+) detecta el monorepo solo; `@app/shared` se consume
como código fuente TypeScript.

## Seguridad

- Credenciales del dispositivo y hash del PIN: solo en `expo-secure-store`.
- El PIN nunca sale del celular; 5 intentos fallidos bloquean 60 s.
