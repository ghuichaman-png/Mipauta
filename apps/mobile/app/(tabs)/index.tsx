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
import { spacing, useTheme } from '../../src/theme';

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

  const { c } = useTheme();
  const allDone = todayItems.length > 0 && doneCount === todayItems.length;

  return (
    <Screen onRefresh={reload} refreshing={refreshing} padded={false} tabBar>
      <View style={styles.header}>
        <View style={{ flex: 1 }}>
          <Text variant="labelMd" color={c.textSoft}>{formatLongDate(snap.today)}</Text>
          <Text variant="displayMd" style={{ marginTop: 6 }}>{'Sesión\nde hoy'}</Text>
        </View>
        {todayItems.length > 0 ? (
          <View style={styles.counter} accessible accessibilityLabel={`${doneCount} de ${todayItems.length} ejercicios hechos`}>
            <Text variant="displayLg" color={allDone ? c.goText : c.signal}>{`${doneCount}/${todayItems.length}`}</Text>
            <Text variant="labelSm" color={c.textSoft}>ejercicios</Text>
          </View>
        ) : null}
      </View>

      <View style={styles.meta}>
        <Text variant="bodyMd" color={c.textSoft}>
          {[snap.conditionLabel, `Semana ${week}`, snap.trainer ? `Tratante: ${snap.trainer}` : null].filter(Boolean).join(' · ')}
        </Text>
        {streak.current > 0 ? (
          <Text variant="labelMd" color={c.goText}>{`Llevas ${streak.current} ${streak.current === 1 ? 'día seguido' : 'días seguidos'}.`}</Text>
        ) : null}
      </View>

      {error ? (
        <View style={styles.pad}>
          <Text variant="bodyMd" color={c.hotText} accessibilityRole="alert">{error}</Text>
        </View>
      ) : null}

      {todayItems.length === 0 ? (
        <View style={styles.pad}>
          <Card>
            <Text variant="titleMd">Hoy es día de descanso</Text>
            <Text variant="bodyMd" color={c.textSoft}>No tienes ejercicios programados hoy.</Text>
          </Card>
        </View>
      ) : (
        todayItems.map((item) => {
          const comp = byItem.get(item.id);
          const state: CardState = comp ? comp.status : item.id === nextId ? 'siguiente' : 'pendiente';
          return (
            <ExerciseCard
              key={item.id}
              item={item}
              state={state}
              completion={comp}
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
  header: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: spacing.sm, paddingHorizontal: spacing.pageMargin, paddingTop: spacing.sm, paddingBottom: spacing.md },
  counter: { alignItems: 'flex-end' },
  meta: { paddingHorizontal: spacing.pageMargin, paddingBottom: spacing.md, gap: 2 },
  pad: { paddingHorizontal: spacing.pageMargin, paddingBottom: spacing.md },
});
