import { MaterialIcons } from '@expo/vector-icons';
import { CAMERA_KEYS, itemsForDate, type CameraKey, type Sensation } from '@app/shared';
import { useCameraPermissions } from 'expo-camera';
import { useLocalSearchParams, useRouter } from 'expo-router';
import * as Speech from 'expo-speech';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { WebView, type WebViewMessageEvent } from 'react-native-webview';
import { PatientGate } from '../../src/components/PatientGate';
import { Button, Screen, Text } from '../../src/components/ui';
import { usePatient } from '../../src/lib/patientData';
import type { CameraMetrics, CameraSeries, Snapshot } from '../../src/lib/queries';
import { spacing, TOUCH, useTheme } from '../../src/theme';

/** Página del modo cámara, servida por el panel web. Corre todo en el celular: no se graba ni envía video. */
const WEB_URL = (process.env.EXPO_PUBLIC_WEB_URL || 'https://mipauta.vercel.app').replace(/\/$/, '');
const MAX_SERIES = 10;

export default function Tecnica() {
  const { itemId } = useLocalSearchParams<{ itemId: string }>();
  return <PatientGate>{(snap) => <TecnicaContent snap={snap} itemId={String(itemId)} />}</PatientGate>;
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

function TecnicaContent({ snap, itemId }: { snap: Snapshot; itemId: string }) {
  const router = useRouter();
  const { c } = useTheme();
  const { save } = usePatient();
  const [permission, requestPermission] = useCameraPermissions();
  const [status, setStatus] = useState<string | null>(null);
  const saving = useRef(false);
  const item = snap.items.find((i) => i.id === itemId);
  const key = item?.exercise.camera_key ?? null;
  const scheduledToday = itemsForDate(snap.items, snap.today).some((i) => i.id === itemId);
  const existing = snap.completions.find((x) => x.plan_item_id === itemId && x.session_date === snap.today);

  useEffect(() => () => { Speech.stop(); }, []);

  if (!item || !key || !(CAMERA_KEYS as readonly string[]).includes(key)) {
    return (
      <Screen>
        <Text variant="displaySm">Este ejercicio no tiene revisión con cámara</Text>
        <Button label="Volver" onPress={() => router.back()} />
      </Screen>
    );
  }

  if (!permission?.granted) {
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

  const uri = `${WEB_URL}/tecnica/index.html?ejercicio=${encodeURIComponent(key)}&app=1`;

  return (
    <Screen scroll={false} padded={false}>
      <StatusBar style="auto" />
      <View style={styles.nav}>
        <Pressable accessibilityRole="button" accessibilityLabel="Volver al ejercicio" onPress={() => router.back()} style={styles.back}>
          <MaterialIcons name="arrow-back" size={22} color={c.text} />
          <Text variant="labelLg">Volver</Text>
        </Pressable>
        <Text variant="labelMd" numberOfLines={1} style={{ flexShrink: 1 }}>{item.exercise.title}</Text>
      </View>
      {!scheduledToday ? (
        <Text variant="bodyMd" style={styles.note}>Este ejercicio no está programado para hoy: puedes practicar, pero la serie no se guarda.</Text>
      ) : null}
      {status ? <Text variant="bodyMd" style={styles.note} accessibilityRole="alert">{status}</Text> : null}
      <WebView
        source={{ uri }}
        originWhitelist={[`${WEB_URL}/*`]}
        onMessage={onMessage}
        javaScriptEnabled
        mediaCapturePermissionGrantType="grant"
        allowsInlineMediaPlayback
        mediaPlaybackRequiresUserAction={false}
        setSupportMultipleWindows={false}
        style={{ flex: 1 }}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  nav: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingHorizontal: spacing.pageMargin, minHeight: TOUCH },
  back: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: TOUCH, paddingRight: spacing.sm },
  note: { paddingHorizontal: spacing.pageMargin, paddingBottom: spacing.sm },
});
