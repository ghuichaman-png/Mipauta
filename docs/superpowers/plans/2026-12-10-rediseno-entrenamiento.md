# Rediseño "Entrenamiento" (Señal + Big Shoulders)

Referencia visual aprobada: `docs/propuestas-visuales/sistema-entrenamiento.html` (paleta Señal, tipografía Big Shoulders Display + Archivo, modo claro y oscuro).

## Decisiones

- **Solo cambia el aspecto.** No se tocan la base de datos, los permisos ni la lógica (adherencia, alertas, PIN, QR). Todos los tests existentes deben seguir pasando.
- **Tokens nuevos**, mismos nombres semánticos donde se pueda: `primary` = señal `#FF5B1F` (con texto en tinta `#131B34`, no blanco, por contraste); `ink` `#131B34` / `ink2` `#1E2A4E` / `ink3` `#34426E`; `go` `#1FC07A` (texto verde `#0A7F4C` sobre fondo claro); `hot` `#E3262F`; `warn` `#F2B21B`; superficies `#F3F5F9`, `#E6EAF2`, línea `#D6DCE7`, texto suave `#5B6581`. Se eliminan los tokens Material que ya no se usan.
- **Tipografía:** Big Shoulders Display 900 para cifras y títulos (con números tabulares), Archivo 400/500/600/800 para texto. Se quitan Manrope, Instrument Sans y Fira Code.
- **Ilustraciones:** siluetas generadas por código a partir de poses definidas en `packages/shared/src/figures.ts`, **una por región corporal** (las 9 de `BODY_REGIONS`), con su flecha de trayectoria. Si el ejercicio tiene imagen propia, se muestra la imagen; si no, la silueta de su región. Las poses las diseña el líder; el implementer solo las dibuja.
- **Fotos y videos integrados** (ver sección "Fotos y videos" de la referencia):
  - Siempre recorte 4:3 centrado (`object-fit: cover`); al subir una imagen en el panel se muestra la vista previa del recorte.
  - En franjas de la sesión y en la biblioteca: **duotono** (tinta→señal en "ahora", tinta→gris azulado en "hecho"), fundido con la franja por la izquierda. Panel: filtro SVG/CSS. App: imagen en escala de grises + capa de color con `mixBlendMode` (soportado en la nueva arquitectura de React Native); si en algún equipo no se ve bien, se cae a la imagen con un velo del color de la franja.
  - En la pantalla del ejercicio: **color real**, con controles propios de la app (botón naranja, barra de avance, tiempo y la serie en curso encima). Los videos de YouTube se reproducen dentro de ese marco.
  - Miniaturas: imagen subida → la imagen; YouTube → su miniatura oficial; Drive o sin imagen → silueta de la región en el mismo marco.
- **Modo oscuro:** la app sigue el modo del teléfono (`useColorScheme`). El panel abre en claro y tiene un botón Claro/Oscuro que se guarda en el navegador.
- **Íconos:** se mantiene Material Symbols en el panel; en la app, `@expo/vector-icons`.

## Tareas

1. **Compartido** – `packages/shared/src/figures.ts`: datos de poses (cabeza, tronco, extremidades, apoyo, trayectoria) por región, y la función `figureForRegion(region)`. Con tests (cada región tiene pose y las coordenadas caen dentro del lienzo 120×90).
2. **Panel: base** – `globals.css` con tokens Señal para claro y oscuro (`[data-theme=dark]`); fuentes en `layout.tsx` con `next/font`; componentes `ui/` (Button, Card, Input, Badge, Chip) al nuevo estilo; componente `Figure` (SVG).
3. **Panel: navegación** – reemplazar la barra lateral por la barra superior marino con marca "Mi**Pauta**", contador de alertas y botón Claro/Oscuro.
4. **Panel: pantallas** – login (franja naranja con silueta), lista de pacientes (adherencia en cifra grande, mini barras de 14 días, insignias de estado), ficha (cabecera naranja con el código en grande, 4 cifras, barras por día, dolor por sesión con umbral 7, pauta vigente con silueta y dosis), alertas, biblioteca, reportes, equipo, usuarios, privacidad y definir clave con el mismo lenguaje.
5. **App: base** – `theme.ts` con paletas claro y oscuro y hook `useTheme()`; fuentes con `@expo-google-fonts/big-shoulders-display` y `@expo-google-fonts/archivo`; `react-native-svg` para las siluetas; componente `Figure`.
6. **App: pantallas** – Sesión de hoy (cabecera con contador, franjas hecho/ahora/pendiente), ejercicio (pantalla naranja, dosis gigante, series marcables, EVA 0–10 en degradado), Mi progreso (cifra gigante, 14 días como barras), Mi pauta, desbloquear y crear PIN (teclado grande), vincular.
7. **Verificación** – tests de todo el monorepo, tipos sin errores, build del panel. Recorrido del panel en el navegador en claro y oscuro (login, lista, ficha). La app se revisa en Expo web.

## Fuera de alcance

Nuevo ícono de la app y splash (se puede hacer después junto con el APK), animaciones más allá de las básicas, cambios de textos de la interfaz salvo los que pide la guía de voz.
