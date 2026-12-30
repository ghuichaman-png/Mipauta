import { MaterialIcons } from '@expo/vector-icons';
import { itemsForDate, type CameraKey, type Sensation } from '@app/shared';
import { useCameraPermissions } from 'expo-camera';
import { useLocalSearchParams, useRouter } from 'expo-router';
import * as Speech from 'expo-speech';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { WebView, type WebViewMessageEvent } from 'react-native-webview';
import { PatientGate } from '../../src/components/PatientGate';
import { Button, Screen, Text } from '../../src/components/ui';
import { usePatient } from '../../src/lib/patientData';
import type { CameraMetrics, CameraSeries, Snapshot } from '../../src/lib/queries';
import { addGuidedSeries, figureKey, tecnicaUrl, WEB_URL } from '../../src/lib/tecnica';
import { spacing, TOUCH, useTheme } from '../../src/theme';

const MAX_SERIES = 10;

export default function Tecnica() {
  const { itemId, modo, serie } = useLocalSearchParams<{ itemId: string; modo?: string; serie?: string }>();
  return <PatientGate>{(snap) => <TecnicaContent snap={snap} itemId={String(itemId)} guide={modo === 'guia'} serie={Number(serie) || 1} />}</PatientGate>;
}

const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : 0);

/** Convierte el mensaje de la página en una serie con solo cifras; descarta cualquier otra cosa. */
function toSeries(msg: Record<string, unknown>, key: CameraKey): CameraSeries | null {
  const resumen = msg.resumen as Record<string, unknown> | undefined;
  const reps = Array.isArray(msg.reps) ? (msg.reps as Record<string, unknown>[]) : null;
  if (!resumen || !reps || reps.length === 0) return null;
  return {
    fecha: new Date().toISOString(),
    ejercicio: key,
    lado: msg.lado === 'der' ? 'der' : 'izq',
    resumen: {
      reps: num(resumen.reps), scoreProm: num(resumen.scoreProm), idaProm: num(resumen.idaProm),
      vueltaProm: num(resumen.vueltaProm), perdidaSerie: num(resumen.perdidaSerie), validas: num(resumen.validas),
    },
    reps: reps.slice(0, 50).map((r) => ({
      n: num(r.n), score: num(r.score), rangoPct: num(r.rangoPct), angMin: num(r.angMin), angMax: num(r.angMax),
      ida: num(r.ida), pausa: num(r.pausa), vuelta: num(r.vuelta), velConc: num(r.velConc), perdidaVel: num(r.perdidaVel),
      fallas: Array.isArray(r.fallas)
        ? (r.fallas as { aviso?: unknown }[]).map((f) => String(f?.aviso ?? '').slice(0, 60)).filter(Boolean).slice(0, 6)
        : [],
    })),
  };
}

/** `guide`: serie siguiendo la figura, sin cámara y sin medir nada. `serie`: la que sigue según el contador del ejercicio. */
function TecnicaContent({ snap, itemId, guide, serie: nextSerie }: { snap: Snapshot; itemId: string; guide: boolean; serie: number }) {
  const router = useRouter();
  const { c } = useTheme();
  const { save } = usePatient();
  const [permission, requestPermission] = useCameraPermissions();
  const [status, setStatus] = useState<string | null>(null);
  const saving = useRef(false);
  const insets = useSafeAreaInsets();
  const item = snap.items.find((i) => i.id === itemId);
  const key = item ? figureKey(item.exercise) : null;
  const scheduledToday = itemsForDate(snap.items, snap.today).some((i) => i.id === itemId);
  const existing = snap.completions.find((x) => x.plan_item_id === itemId && x.session_date === snap.today);

  useEffect(() => () => { Speech.stop(); }, []);

  // Fija al abrir: si cambiara al guardar una serie, la página se recargaría en medio de la sesión.
  const [uri] = useState(() => {
    if (!item) return WEB_URL;
    const q: Record<string, string | number> = { modo: guide ? 'guia' : 'camara', app: 1, top: Math.round(insets.top), bottom: Math.round(insets.bottom) };
    if (item.reps) q.reps = item.reps;
    if (item.sets) {
      q.series = item.sets;
      q.serie = guide ? nextSerie : (existing?.camera_metrics?.series.length ?? 0) + 1;
    }
    return tecnicaUrl(item.exercise, q);
  });

  if (!item || !key || (!guide && !item.exercise.camera_check)) {
    return (
      <Screen>
        <Text variant="displaySm">{guide ? 'Este ejercicio no tiene figura' : 'Este ejercicio no tiene revisión con cámara'}</Text>
        <Button label="Volver" onPress={() => router.back()} />
      </Screen>
    );
  }

  if (!guide && !permission?.granted) {
    return (
      <Screen>
        <Text variant="displaySm">Revisar tu técnica con la cámara</Text>
        <Text variant="bodyMd" color={c.textSoft}>
          Pon el celular fijo, a unos 2 a 3 metros. La app te va diciendo en voz alta cómo vas. El video no se graba ni sale del celular: solo se guardan las cifras de la serie.
        </Text>
        <Button label="Permitir la cámara" onPress={requestPermission} />
        <Button kind="secondary" label="Volver" onPress={() => router.back()} />
      </Screen>
    );
  }

  async function onMessage(e: WebViewMessageEvent) {
    if (!e.nativeEvent.url.startsWith(`${WEB_URL}/tecnica/`)) return; // solo nuestra página
    let msg: Record<string, unknown>;
    try { msg = JSON.parse(e.nativeEvent.data); } catch { return; }
    if (msg.tipo === 'voz' && typeof msg.texto === 'string') {
      Speech.stop();
      Speech.speak(msg.texto.slice(0, 120), { language: 'es-CL', rate: 1.05 });
      return;
    }
    if (guide) {
      // No se midió nada: no se guardan cifras. La serie se suma al contador de la pantalla del ejercicio.
      if (msg.tipo === 'serie' && msg.modo === 'guia' && num(msg.reps) > 0) addGuidedSeries(itemId);
      return;
    }
    if (msg.tipo !== 'serie' || !scheduledToday || saving.current) return;
    const serie = toSeries(msg, key as CameraKey);
    if (!serie) return;
    saving.current = true;
    setStatus('Guardando la serie…');
    try {
      const prev = existing?.camera_metrics?.series ?? [];
      const cameraMetrics: CameraMetrics = { series: [...prev, serie].slice(-MAX_SERIES) };
      await save({
        planItemId: itemId,
        status: 'hecho',
        pain: existing?.pain ?? null,
        sensations: (existing?.sensations ?? []) as Sensation[],
        note: existing?.note ?? '',
        cameraMetrics,
      });
      setStatus('Serie guardada en tu registro de hoy.');
    } catch {
      setStatus('No pudimos guardar la serie. Revisa tu conexión.');
    } finally {
      saving.current = false;
    }
  }

  const notice = status ?? (guide || scheduledToday ? null : 'No está programado para hoy: puedes practicar, pero no se guarda.');

  return (
    <View style={styles.root}>
      <StatusBar style="light" />
      <WebView
        source={{ uri }}
        originWhitelist={[`${WEB_URL}/*`]}
        onMessage={onMessage}
        javaScriptEnabled
        mediaCapturePermissionGrantType="grant"
        allowsInlineMediaPlayback
        mediaPlaybackRequiresUserAction={false}
        setSupportMultipleWindows={false}
        textZoom={100} // el tamaño de letra del celular desarmaba los controles sobre la cámara
        style={styles.web}
      />
      <View style={[styles.nav, { top: insets.top + 6 }]} pointerEvents="box-none">
        <Pressable accessibilityRole="button" accessibilityLabel="Volver al ejercicio" onPress={() => router.back()} style={styles.back}>
          <MaterialIcons name="arrow-back" size={22} color="#FFFFFF" />
          <Text variant="labelLg" color="#FFFFFF">Volver</Text>
        </Pressable>
        {notice ? (
          <View style={styles.notice} pointerEvents="none">
            <Text variant="labelSm" color="#FFFFFF" numberOfLines={2} accessibilityRole="alert">{notice}</Text>
          </View>
        ) : null}
      </View>
    </View>
  );
}

const GLASS = 'rgba(10,8,6,0.6)';
const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#000000' },
  web: { flex: 1, backgroundColor: '#000000' },
  nav: { position: 'absolute', left: 12, right: 12, flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  back: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: TOUCH, paddingHorizontal: 14, borderRadius: TOUCH / 2, backgroundColor: GLASS },
  notice: { flexShrink: 1, borderRadius: 14, paddingHorizontal: 12, paddingVertical: 8, backgroundColor: GLASS },
});
