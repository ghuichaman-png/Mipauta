import { MaterialIcons } from '@expo/vector-icons';
import { formatDays, formatDose, itemsForDate, treatmentWeek, type Sensation } from '@app/shared';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { EvaScale } from '../../src/components/EvaScale';
import { HoldTimer } from '../../src/components/HoldTimer';
import { MediaPlayer } from '../../src/components/MediaPlayer';
import { PatientGate } from '../../src/components/PatientGate';
import { SeriesCounter } from '../../src/components/SeriesCounter';
import { Button, Card, Screen, Text } from '../../src/components/ui';
import { usePatient } from '../../src/lib/patientData';
import type { Snapshot } from '../../src/lib/queries';
import { colors, radius, spacing } from '../../src/theme';

export default function Detalle() {
  const { itemId } = useLocalSearchParams<{ itemId: string }>();
  return <PatientGate>{(snap) => <DetalleContent snap={snap} itemId={String(itemId)} />}</PatientGate>;
}

function DetalleContent({ snap, itemId }: { snap: Snapshot; itemId: string }) {
  const router = useRouter();
  const { save } = usePatient();
  const item = snap.items.find((i) => i.id === itemId);
  const existing = snap.completions.find((c) => c.plan_item_id === itemId && c.session_date === snap.today);
  const [pain, setPain] = useState<number | null>(existing?.pain ?? null);
  const [seriesDone, setSeriesDone] = useState(0);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const lock = useRef(false); // evita doble toque

  if (!item) {
    return (
      <Screen>
        <Text variant="titleLg">No encontramos este ejercicio</Text>
        <Button label="Volver" onPress={() => router.back()} />
      </Screen>
    );
  }

  const today = itemsForDate(snap.items, snap.today);
  const scheduledToday = today.some((i) => i.id === item.id);
  const list = scheduledToday ? today : snap.items;
  const index = list.findIndex((i) => i.id === item.id) + 1;
  const week = treatmentWeek(snap.plan.start_date, snap.today) ?? 1;
  const trainer = snap.trainer ? snap.trainer : 'tu tratante';
  const steps = item.exercise.instructions ?? [];

  async function complete() {
    if (lock.current) return;
    lock.current = true;
    setSaving(true);
    setError(null);
    try {
      await save({
        planItemId: item!.id,
        status: 'hecho',
        pain,
        sensations: (existing?.sensations ?? []) as Sensation[],
        note: existing?.note ?? '',
      });
      router.back();
    } catch {
      setError('No pudimos guardar tu registro. Revisa tu conexión e inténtalo de nuevo.');
    } finally {
      lock.current = false;
      setSaving(false);
    }
  }

  return (
    <Screen>
      <View style={styles.nav}>
        <Pressable accessibilityRole="button" accessibilityLabel="Volver a Mi rutina" onPress={() => router.back()} style={styles.back}>
          <MaterialIcons name="arrow-back" size={20} color={colors.primary} />
          <Text variant="labelLg" color={colors.primary}>Mi rutina</Text>
        </Pressable>
        <Text variant="labelMd" color={colors.onSurfaceVariant}>{`Ejercicio ${index} de ${list.length}`}</Text>
      </View>

      <View style={{ gap: spacing.xs }}>
        <View style={styles.row}>
          <View style={styles.tag}>
            <Text variant="labelSm" color={colors.primary}>{`${snap.conditionLabel} · Sem. ${week}`}</Text>
          </View>
          <Text variant="labelSm" color={colors.onSurfaceVariant}>{formatDays(item.schedule.days)}</Text>
        </View>
        <Text variant="displayMobile">{item.exercise.title}</Text>
        <Text variant="monoMd" color={colors.onSurfaceVariant}>{formatDose(item)}</Text>
      </View>

      <MediaPlayer exercise={item.exercise} />

      {item.sets || item.hold_seconds ? (
        <Card style={{ gap: spacing.md }}>
          {item.sets ? <SeriesCounter sets={item.sets} done={seriesDone} onToggle={setSeriesDone} /> : null}
          {item.hold_seconds ? <HoldTimer seconds={item.hold_seconds} /> : null}
        </Card>
      ) : null}

      <Card style={{ gap: spacing.sm }}>
        <Text variant="titleMd">{snap.trainer ? `Indicaciones de ${trainer}` : 'Indicaciones de tu tratante'}</Text>
        {steps.map((s, i) => (
          <Text key={i} variant="bodyMd" color={colors.onSurfaceVariant}>{`${i + 1}. ${s}`}</Text>
        ))}
        {item.exercise.description ? <Text variant="bodyMd" color={colors.onSurfaceVariant}>{item.exercise.description}</Text> : null}
        {item.notes ? <Text variant="bodyMd" color={colors.onSurface}>{item.notes}</Text> : null}
        <View style={styles.warn}>
          <MaterialIcons name="info" size={18} color={colors.onWarningContainer} />
          <Text variant="bodyMd" color={colors.onWarningContainer} style={{ flex: 1 }}>Detente si el dolor supera EVA 5</Text>
        </View>
      </Card>

      <Card style={{ gap: spacing.md }}>
        <Text variant="titleMd">Registrar sensación</Text>
        <EvaScale value={pain} onChange={setPain} disabled={saving || !scheduledToday} />
        {!scheduledToday ? (
          <Text variant="bodyMd" color={colors.onSurfaceVariant}>Este ejercicio no está programado para hoy.</Text>
        ) : null}
        {error ? <Text variant="bodyMd" color={colors.error} accessibilityRole="alert">{error}</Text> : null}
        <Button
          label={existing?.status === 'hecho' ? 'Actualizar registro' : 'Completar ejercicio'}
          onPress={complete}
          loading={saving}
          disabled={!scheduledToday}
        />
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  nav: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  back: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44 },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  tag: { paddingHorizontal: 10, paddingVertical: 2, borderRadius: radius.full, backgroundColor: colors.surfaceLow },
  warn: {
    flexDirection: 'row',
    gap: spacing.sm,
    alignItems: 'flex-start',
    backgroundColor: colors.warningContainer,
    borderRadius: radius.sm,
    padding: spacing.sm,
  },
});
