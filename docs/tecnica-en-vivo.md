# Técnica en vivo (modo cámara)

El paciente abre un ejercicio marcado con cámara y toca **Revisar mi técnica con la cámara**. La app abre
`/tecnica/index.html` del panel web dentro de un WebView. La página sigue la pose en el celular
(MediaPipe Pose Landmarker 1.3.0), cuenta repeticiones, mide ángulos y tempo por fase, avisa por voz
(la app habla con `expo-speech`) y, al terminar la serie, manda solo las cifras a la app, que las guarda en
`completions.camera_metrics` del registro de hoy. No se graba ni se envía video.

## Piezas
- `supabase/migrations/0008_tecnica_en_vivo.sql`: `exercises.camera_key` y `completions.camera_metrics` (objeto, tope 32 KB).
- `packages/shared`: `CAMERA_KEYS`, `CAMERA_LABELS` y `camera_key` en `exerciseInput`.
- `apps/web`: selector "Revisión de técnica con cámara" en la biblioteca; página estática en `public/tecnica/`
  (`coach.js` = lógica pura; `app.js` = cámara, dibujo, voz). `/tecnica/` no pide sesión y tiene `camera=(self)`.
- `apps/mobile`: pantalla `app/tecnica/[itemId].tsx`, botón en `app/ejercicio/[itemId].tsx`, `expo-speech`,
  texto del permiso de cámara actualizado.

## Guía de la repetición
Aspecto aprobado: `docs/referencia-guia.html`, opción "Ambos". Se prende y apaga en Ajustes (**Figura guía** y
**Fantasma sobre ti**); con las dos apagadas queda solo el texto. La geometría y el ritmo son funciones puras de `coach.js`
(`ghostPose`, `guideFigure`, `guideAt`) y nada se guarda.
- El fantasma usa los largos de la persona medidos en reposo al inicio de cada repetición. En sentadilla y sentarse y
  pararse se ancla al tobillo; en curl y elevación lateral, al hombro.
- `meta` y `tempo` definen la pose final y el ritmo. `tempo.pausa` (opcional) sostiene la guía al final del recorrido.
- `troncoTibia` reparte el ángulo entre tibia y tronco (1 = paralelos). La inclinación sale de dejar el hombro sobre el
  tobillo, sin pasar el límite de tronco de la regla.
- Si en la ida la persona va más de 15 % por delante (`AHEAD`), sus segmentos se ponen rojos y aparece el aviso de tempo.

## Estabilidad de la medición
Valores técnicos de `coach.js`, no clínicos; salieron de revisar un video real y no están validados.
- El lado medido queda fijo durante la repetición. De frente manda el brazo más levantado y, si suben los dos, la guía muestra los dos.
- El reposo se aprende de la persona cuando se queda quieta (hasta 30 % del recorrido); el rango se puntúa siempre con la regla.
- Se descartan saltos de más de 600°/s y repeticiones de menos de 0,6 s. Una falla debe durar 0,2 s para avisarse.
- Faltar 3° o menos para la meta no se marca como falta de recorrido (error de medición).

## Parámetros que manda la app
`ejercicio`, `reps` (meta: al llegar avisa y cierra la serie), `series` y `serie` (número actual), `top` y `bottom`
(márgenes en px, porque la app dibuja "Volver" sobre la cámara). Sin ellos la página funciona sin meta.

## Orden para publicar (importa)
1. Aplicar la migración 0008 en Supabase **antes** de publicar el panel: el panel nuevo escribe `camera_key`.
2. Publicar el panel (push a `main` → Vercel).
3. En la biblioteca, elegir el modo cámara en los ejercicios que corresponda.
4. Nueva APK: `npm run build:preview -w @app/mobile` (opcional `EXPO_PUBLIC_WEB_URL` en EAS; por defecto https://mipauta.vercel.app).

## Pendiente
- Mostrar las series de cámara en la ficha del paciente del panel.
- Reglas (umbrales) por paciente o por ejercicio definidas por el tratante; hoy usa los valores de `coach.js`.
- Los valores de `coach.js` son de prueba, no criterios clínicos validados.
