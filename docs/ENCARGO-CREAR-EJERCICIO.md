# Encargo: nueva creación de ejercicios en MiPauta

Antes de empezar:
1. Copia `referencia-crear-ejercicio.html` a `docs/referencia-crear-ejercicio.html` y este archivo a `docs/ENCARGO-CREAR-EJERCICIO.md`.
2. Para la parte 4: crea una clave de la API de Gemini en un proyecto de Google con facturación activa (la clave del nivel gratis no sirve, ver "Datos y privacidad"). Agrégala en Vercel, proyecto "mipauta", como variable `GEMINI_API_KEY` para Production y Preview.
3. En Claude Code, dentro de la carpeta de MiPauta, escribe: `Lee docs/ENCARGO-CREAR-EJERCICIO.md y haz lo que pide.`

---

Rediseña la creación de ejercicios del panel (apps/web/src/app/(panel)/biblioteca) y lo que el paciente ve de cada ejercicio. El diseño aprobado está en docs/referencia-crear-ejercicio.html: ábrelo en el navegador y usa la versión **"A · Una página"**. La versión "B · Por pasos" no se construye. La pestaña "Cómo es hoy" explica qué se corrige. El análisis de video de la referencia es simulado; aquí se hace de verdad.

Trabaja en 4 partes, en este orden, con un commit por parte. Corre `npm run typecheck` y `npm test` antes de cada commit. Al final, haz push a main.

## Parte 1. Datos

Migración `supabase/migrations/0009_creacion_ejercicios.sql`. Aplícala en Supabase como las anteriores.
- `exercises.dose_type text not null default 'reps'`, con check `in ('reps','tiempo','sostener')`. Backfill: si `default_reps` es null y `hold_seconds` no es null, usa `'sostener'`.
- `exercises.default_duration_seconds int`, con check entre 5 y 3600.
- `exercises.camera_check boolean not null default false`. Backfill: `true` donde `camera_key` no es null, para que lo que ya existe siga igual.
- `exercises.camera_rules jsonb`. Check: que sea objeto y que `pg_column_size` sea ≤ 4000.
- `exercises.ai_assisted boolean not null default false`.
- Tabla `ai_usage` (user_id, at, kind) con RLS que deje a cada miembro del equipo insertar y leer solo sus filas. Sirve para el límite diario de la parte 4. audit_log no sirve, porque solo la escribe el service role.
- Check: `camera_key is null or dose_type = 'reps'`.

`camera_key` pasa a significar "movimiento de la figura" (null = sin figura). `camera_check` dice si además hay revisión con cámara. `camera_rules` guarda las reglas del tratante en **el mismo formato de `EXERCISES` en apps/web/public/tecnica/coach.js**: `{ reposo, meta, tempo: { ida, vuelta, pausa }, troncoTibia?, limites: [{ medida, max | min | maxCambio, aviso, detalle }], msgRango }`. Los avisos apagados simplemente no se guardan. `principal`, `vista`, `ida` y `nombre` no se guardan, salen siempre de la plantilla de ese movimiento. Si `camera_rules` es null, se usan los valores de partida de la plantilla.

En packages/shared:
- `exerciseInput` suma `dose_type`, `default_duration_seconds`, `camera_check`, `camera_rules` y `ai_assisted`.
- Con `reps`, la dosis son series y repeticiones, y `hold_seconds` es la pausa de cada repetición. Con `tiempo`, `default_duration_seconds` es obligatorio y las repeticiones van en null. Con `sostener`, `hold_seconds` es obligatorio (1 a 300) y las repeticiones van en null.
- Esquema zod `cameraRules`:
  - reposo y meta enteros entre 0 y 180, que se separen al menos 15°;
  - tempo: ida y vuelta entre 0,3 y 10 s, pausa entre 0 y 10 s;
  - troncoTibia opcional, entre 0 y 3;
  - hasta 4 límites: `medida` entre las claves de MEASURES, un solo tipo de regla con valor entre 0 y 180, aviso de 1 a 24 caracteres y detalle de hasta 80;
  - msgRango de hasta 40 caracteres.
- `camera_check` exige `camera_key`.
- Agrega pruebas.

PlanBuilder: al elegir el ejercicio, prellena según `dose_type` (también la duración desde `default_duration_seconds`) y muestra solo los campos de ese tipo.

## Parte 2. Formulario del panel

Reemplaza ExerciseForm por el de la referencia, versión A: cinco secciones con su número, que pasa a ✓ cuando la sección está bien, y la vista del celular del paciente fija a la derecha desde 980 px de ancho. Abajo va una barra con "Falta corregir N campos" y el botón Crear.

1. **Lo básico:** nombre, zona como chips y fase opcional.
2. **Dosis:** tres tarjetas de tipo (Repeticiones, Por tiempo, Sostener) y solo los números de ese tipo. Debajo, el texto "En cada paciente se puede cambiar".
3. **Video o imagen:** chips Link / Subir video / Imagen. Mantén la subida actual (storagePathFor, attachExerciseMedia).
4. **Indicaciones:**
   - frase corta (execution_hint, con contador y el texto "se ve en la lista del paciente");
   - pasos como filas que se agregan, se suben, se bajan y se borran (máximo 10, de 200 caracteres cada uno);
   - precauciones (description).
5. **Figura y cámara** (solo con tipo Repeticiones):
   - Interruptor "Figura que hace el ejercicio" y otro de "Revisión con cámara". La cámara exige la figura.
   - Tarjetas de los 4 movimientos con su figura chica.
   - Inicio y meta en grados, con un deslizador para la meta.
   - Ritmo: ida, pausa y vuelta, con el nombre de cada fase según el movimiento.
   - Avisos de técnica, solo si la cámara está encendida: cada uno con interruptor, tipo de regla, grados, aviso corto y explicación. También el mensaje si no llega a la meta.
   - Botón "Volver a los valores de partida".
   - Panel oscuro con la figura haciendo la repetición, la palabra de la fase, los segundos y la línea naranja de la meta. **Dibújala con `guideFigure` y `guideAt` de /tecnica/coach.js (import dinámico desde el cliente), no con una copia de la geometría**, para que el tratante vea exactamente la figura que verá el paciente.
   - Botón "Probar con mi celular": muestra un código QR (librería `qrcode`) que abre `/tecnica/index.html` con el movimiento y las reglas que están en el formulario, sin guardar nada.

Celular de la derecha: pestañas Ejercicio, Con figura, Con cámara y Mi rutina, como en la referencia. Se actualiza mientras se escribe. Usa `doseParts`.

Ficha del ejercicio ([id]/page.tsx): muestra el tipo, la dosis, y si tiene figura y cámara, el movimiento, la meta y el ritmo.

## Parte 3. Lo que ve y hace el paciente

La idea es que el paciente vea primero cómo se hace el ejercicio con la figura, y después, con la figura o con la cámara, haga las series guiado por esa misma figura y su ritmo.

En apps/mobile:
- queries.ts: trae `dose_type`, `camera_check` y `camera_rules`.
- ejercicio/[itemId].tsx: si el ejercicio tiene `camera_key`, arriba va un selector "Así se hace" (abierto por defecto) / "Video".
  - "Así se hace" es un WebView de `${WEB_URL}/tecnica/index.html?modo=demo&ejercicio=KEY&reglas=…`, del tamaño del recuadro de video (4:3), sin cámara ni sonido.
  - Debajo de la dosis van los botones "Hacer con la figura" (va a /tecnica/[itemId] con modo guía) y "Hacer con la cámara" (solo si `camera_check`).
- tecnica/[itemId].tsx: agrega `modo` (`guia` o `camara`) y `reglas` (JSON de `camera_rules` en base64url) a la URL. En modo guía no pidas permiso de cámara. Una serie hecha en modo guía no guarda `camera_metrics`, porque no se midió nada. Elige la forma más simple de que cuente: sumarla al contador de series al volver a la pantalla del ejercicio, o guardar el registro del día como hecho igual que el botón actual. Dime cuál elegiste.
- Si no agregas módulos nativos, esto llega por la actualización OTA (expo-updates). Avísame si alguna parte necesita APK nueva.

En apps/web/public/tecnica:
- **Reglas del tratante:** lee `reglas`, decodifícalas y valídalas con los mismos límites del esquema `cameraRules`. Si algo falla, usa la plantilla y escribe un aviso en la consola. Combínalas con la plantilla de `EXERCISES[ejercicio]`. Cuando vienen reglas, oculta "Reglas del ejercicio" en Ajustes e ignora las reglas guardadas en el celular. Así el paciente no puede cambiar lo que definió el tratante. El editor solo queda cuando no vienen reglas.
- **`modo=demo`:** solo la figura guía, grande, repitiendo una repetición tras otra al ritmo de las reglas, con BAJA/SUBE (o ABAJO/ARRIBA en la pausa) y los segundos. Sin cámara, sin voz y sin controles.
- **`modo=guia`:** pantalla completa sin cámara, con la figura grande, la palabra de la fase con los segundos, "Repetición x de N" y la serie. La voz dice "baja" y "sube" según la preferencia de voz que ya existe. Lleva Iniciar, Pausa y Terminar. Al cerrar la serie envía `{ tipo: 'serie', modo: 'guia', reps }`.
- **Modo cámara:** igual que hoy, pero con las reglas del tratante.
- La figura de los tres modos sale de `guideFigure`, `guideAt` y `ghostPose`. No agregues criterios clínicos nuevos.

## Parte 4. Crear desde un video

Arriba del formulario va el recuadro "Empezar desde un video", con dos entradas. Si falta `GEMINI_API_KEY`, el recuadro no se muestra.

**Link de YouTube**
- Valida el link con `parseVideoLink`.
- Una server action envía el link a Gemini como video y pide JSON con esquema:
  - nombre;
  - zona (enum BODY_REGIONS);
  - tipo de dosis, con series y repeticiones o segundos sugeridos;
  - frase corta, pasos y precauciones, en español de Chile, tuteando al paciente y en frases simples;
  - movimiento entre las 4 claves, o null;
  - vista (lado o frente);
  - `es_ejercicio` (si es false, muestra "No parece un ejercicio").
- Si Gemini no puede ver el video, muestra "Solo funciona con videos públicos de YouTube".
- La parte de cámara queda con los valores de partida del movimiento, porque desde YouTube no se miden ángulos.

**Video propio**
- Recibe un MP4 o WebM de hasta 50 MB. Junto al botón va el texto "Solo videos del equipo, nunca de pacientes".
- **Medición en el navegador:** usa PoseLandmarker en modo VIDEO, cargado igual que en public/tecnica/app.js (mismo paquete, versión y modelo), a unos 15 cuadros por segundo. Con el ángulo principal de cada movimiento y RepTracker, separa las repeticiones.
  - reposo = mediana del ángulo al inicio de cada repetición;
  - meta = mediana del extremo;
  - ida y vuelta = mediana de la duración de cada fase, redondeada a 0,5 s;
  - pausa, si el extremo se sostiene 0,5 s o más.
- El movimiento lo decide Gemini y los números, la medición. Si hay menos de 2 repeticiones o la pose se ve mal, no llenes la cámara y muestra "No pude medir el video; quedan los valores de partida".
- Deja la medición como función pura en coach.js, con pruebas sobre una serie de ángulos inventada.
- **Gemini con el video propio:** súbelo a la API de archivos de Gemini desde el servidor (nunca desde el navegador, porque la clave es solo del servidor), espera a que se procese, pide el mismo JSON y **borra el archivo de Gemini al terminar**. Elige tú la forma más simple de llevar el video al servidor dentro de los límites de Vercel (por ejemplo, subirlo antes a una carpeta temporal de Storage del usuario y borrarlo después) y explícame cuál elegiste.

**En los dos casos**
- Cada campo llenado lleva la marca "Sugerido" hasta que alguien lo edita, y se guarda `ai_assisted = true`.
- Si la IA llenó las indicaciones, el botón Crear se activa solo después de marcar "Revisé las indicaciones".
- La dosis siempre la confirma el tratante.
- Pon un límite de 20 análisis por usuario al día, registrados en la tabla `ai_usage` con kind `video`. Al pasarlo, muestra "Llegaste al límite de hoy".

Gemini: usa el SDK oficial `@google/genai` y el modelo Flash vigente. Revisa antes la documentación actual en https://ai.google.dev/gemini-api/docs/video-understanding. El 2 de noviembre de 2026 mostraba `gemini-3.8-flash` con `ai.interactions.create`, pero puede haber cambiado. Usa salida JSON con esquema y valida la respuesta con zod antes de llenar el formulario.

## Datos y privacidad

- La clave debe ser de un proyecto con facturación activa. Los términos de la API de Gemini (versión de octubre de 2025) dicen que en el nivel gratis Google usa lo enviado para mejorar sus productos, que puede haber revisión humana y que no se debe enviar información personal. En el nivel pago no se usa para mejorar productos.
- No guardes el JSON crudo de Gemini ni los cuadros del video. Guarda solo lo que el tratante acepte en el formulario.
- El link de YouTube con Gemini es una función en preview: solo videos públicos, y el precio y los límites pueden cambiar. Deja el mensaje de error claro para cuando falle.

## Qué no hacer

- No construyas la versión B ni la figura grabada desde el video propio (queda para después).
- No cambies cómo se guardan las series con cámara (`camera_metrics`).
- Los valores de partida de los 4 movimientos son los que ya están en coach.js. Son una propuesta para que el tratante revise, no un criterio clínico nuevo.

Al terminar, dime qué probaste y qué no pudiste probar: en particular, la medición con un video real de cada movimiento y el análisis de un link de YouTube.
