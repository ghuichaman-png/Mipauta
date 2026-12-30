import { StyleSheet, View } from 'react-native';
import { WebView } from 'react-native-webview';
import type { ExerciseRow } from '../lib/queries';
import { tecnicaUrl, WEB_URL } from '../lib/tecnica';
import { radius, useTheme } from '../theme';
import { Text } from './ui';

/** "Así se hace": la figura repite el ejercicio con el recorrido y el ritmo del tratante. Sin cámara ni sonido. */
export function FigureDemo({ exercise }: { exercise: ExerciseRow }) {
  const { c } = useTheme();
  return (
    // No recibe toques: así la pantalla se desplaza también al arrastrar sobre la figura.
    <View style={[styles.frame, { backgroundColor: c.ink }]} pointerEvents="none" accessible accessibilityRole="image" accessibilityLabel={`Figura que muestra cómo se hace: ${exercise.title}`}>
      <WebView
        source={{ uri: tecnicaUrl(exercise, { modo: 'demo' }) }}
        originWhitelist={[`${WEB_URL}/*`]}
        javaScriptEnabled
        scrollEnabled={false}
        textZoom={100}
        renderError={() => (
          <View style={[styles.error, { backgroundColor: c.ink }]}>
            <Text variant="bodyMd" color={c.onInk} style={{ textAlign: 'center' }}>No pudimos cargar la figura. Revisa tu conexión.</Text>
          </View>
        )}
        style={{ flex: 1, backgroundColor: c.ink }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  frame: { width: '100%', aspectRatio: 4 / 3, borderRadius: radius.xxl, overflow: 'hidden' },
  error: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, alignItems: 'center', justifyContent: 'center', padding: 16 },
});
