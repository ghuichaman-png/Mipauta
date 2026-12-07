import { MaterialIcons } from '@expo/vector-icons';
import { currentStreak, itemsForDate, treatmentWeek, type Sensation } from '@app/shared';
import { useRouter } from 'expo-router';
import { useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { ExerciseCard, type CardState } from '../../src/components/ExerciseCard';
import { PatientGate } from '../../src/components/PatientGate';
import { Card, Screen, Text } from '../../src/components/ui';
import { formatLongDate } from '../../src/lib/dates';
import { usePatient } from '../../src/lib/patientData';
import { toShared, type Snapshot } from '../../src/lib/queries';
import { colors, radius, spacing } from '../../src/theme';

export default function Hoy() {
  const { refreshing, reload } = usePatient();
  return (
    <PatientGate>
      {(snap) => <HoyContent snap={snap} refreshing={refreshing} reload={reload} />}
    </PatientGate>
  );
}



function HoyContent({ snap, refreshing, reload }: { snap: Snapshot; refreshing: boolean; reload: () => Promise<void> }) {
  const router = useRouter();
  const { save } = usePatient();
  const [savingId, setSavingId] = useState<string | null>(null);
  const lock = useRef(false); // evita doble toque
  const [error, setError] = useState<string | null>(null);

  const todayItems = itemsForDate(snap.items, snap.today);
  const byItem = new Map(snap.completions.filter((c) => c.session_date === snap.today).map((c) => [c.plan_item_id, c]));
  const doneCount = todayItems.filter((i) => byItem.get(i.id)?.status === 'hecho').length;
  const pct = todayItems.length ? Math.round((doneCount / todayItems.length) * 100) : 0;
  const streak = currentStreak(snap.items, snap.completions.map(toShared), snap.today, snap.plan.start_date);
  const week = treatmentWeek(snap.plan.start_date, snap.today) ?? 1;
  const nextId = todayItems.find((i) => !byItem.has(i.id))?.id;

  async function record(
    itemId: string,
    status: 'hecho' | 'no_pude',
    v: { pain: number | null; sensations: Sensation[]; note: string },
  ) {
    if (lock.current) return;
    lock.current = true;
    setSavingId(itemId);
    setError(null);
    try {
      await save({ planItemId: itemId, status, pain: v.pain, sensations: v.sensations, note: v.note });
    } catch {
      setError('No pudimos guardar tu registro. Revisa tu conexión e inténtalo de nuevo.');
    } finally {
      lock.current = false;
      setSavingId(null);
    }
  }

  return (
    <Screen onRefresh={reload} refreshing={refreshing}>
      <View style={styles.top}>
        <View style={{ flex: 1 }}>
          <Text variant="labelMd" color={colors.onSurfaceVariant}>{formatLongDate(snap.today)}</Text>
          <Text variant="displayMobile">Hola</Text>
        </View>
        <View style={styles.streak} accessibilityLabel={`Racha de ${streak.current} días`}>
          <MaterialIcons name="local-fire-department" size={16} color={colors.accent} />
          <Text variant="labelMd" color={colors.onWarningContainer}>{`${streak.current} ${streak.current === 1 ? 'día' : 'días'}`}</Text>
        </View>
      </View>

      <Card style={{ gap: spacing.sm }}>
        <View style={styles.row}>
          <Text variant="titleMd">Tu pauta de hoy</Text>
          <Text variant="monoMd" color={colors.primary}>{`${doneCount} / ${todayItems.length} hechos`}</Text>
        </View>
        <View style={styles.track}>
          <View style={[styles.fill, { width: `${pct}%` }]} />
        </View>
        <Text variant="bodyMd" color={colors.onSurfaceVariant}>
          {[snap.conditionLabel, `Semana ${week}`, snap.trainer ? `Tratante: ${snap.trainer}` : null].filter(Boolean).join(' · ')}
        </Text>
      </Card>

      {error ? <Text variant="bodyMd" color={colors.error} accessibilityRole="alert">{error}</Text> : null}

      {todayItems.length === 0 ? (
        <Card>
          <Text variant="titleMd">Hoy es día de descanso</Text>
          <Text variant="bodyMd" color={colors.onSurfaceVariant}>No tienes ejercicios programados hoy.</Text>
        </Card>
      ) : (
        todayItems.map((item) => {
          const c = byItem.get(item.id);
          const state: CardState = c ? c.status : item.id === nextId ? 'siguiente' : 'pendiente';
          return (
            <ExerciseCard
              key={item.id}
              item={item}
              state={state}
              completion={c}
              saving={savingId === item.id}
              onOpen={() => router.push({ pathname: '/ejercicio/[itemId]', params: { itemId: item.id } })}
              onSave={(v) => void record(item.id, 'hecho', v)}
              onSkip={(v) => void record(item.id, 'no_pude', v)}
            />
          );
        })
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  streak: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: radius.full,
    backgroundColor: colors.warningContainer,
  },
  track: { height: 10, borderRadius: radius.full, backgroundColor: colors.surfaceContainer, overflow: 'hidden' },
  fill: { height: '100%', backgroundColor: colors.primary, borderRadius: radius.full },
});
