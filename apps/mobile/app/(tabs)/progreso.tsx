import { MaterialIcons } from '@expo/vector-icons';
import {
  adherence,
  currentStreak,
  treatmentWeek,
  weekStatus,
  weeklyPainAverages,
} from '@app/shared';
import { StyleSheet, View } from 'react-native';
import { PatientGate } from '../../src/components/PatientGate';
import { Card, Screen, Text } from '../../src/components/ui';
import { addDays, formatRange, mondayOf } from '../../src/lib/dates';
import { usePatient } from '../../src/lib/patientData';
import { adherenceWindowStart, toShared, type Snapshot } from '../../src/lib/queries';
import { colors, radius, spacing } from '../../src/theme';

const LETTERS = ['L', 'M', 'X', 'J', 'V', 'S', 'D'];

export default function Progreso() {
  const { refreshing, reload } = usePatient();
  return (
    <PatientGate>{(snap) => <ProgresoContent snap={snap} refreshing={refreshing} reload={reload} />}</PatientGate>
  );
}

function ProgresoContent({ snap, refreshing, reload }: { snap: Snapshot; refreshing: boolean; reload: () => Promise<void> }) {
  const completions = snap.completions.map(toShared);
  const { today, plan, items } = snap;
  const week = treatmentWeek(plan.start_date, today) ?? 1;
  const totalWeeks = Math.max(week, treatmentWeek(plan.start_date, plan.end_date) ?? week);
  const streak = currentStreak(items, completions, today, plan.start_date);

  // Hoy con ejercicios pendientes no cuenta todavía en la adherencia de 14 días.
  const todayPending = weekStatus(items, completions, mondayOf(today), today).find((d) => d.date === today)?.state;
  const adhEnd = todayPending === 'pendiente' || todayPending === 'parcial' ? addDays(today, -1) : today;
  const adhStart = adherenceWindowStart(plan.start_date, today);
  const adh = adhEnd < adhStart ? { scheduled: 0, done: 0, rate: null } : adherence(items, completions, adhStart, adhEnd);

  const monday = mondayOf(today);
  const days = weekStatus(items, completions, monday, today).map((d) =>
    d.date < plan.start_date || d.date > plan.end_date ? { ...d, state: 'descanso' as const } : d,
  );
  const pain = weeklyPainAverages(completions, plan.start_date, today).slice(-6);
  const hasPain = pain.some((p) => p.average !== null);

  return (
    <Screen onRefresh={reload} refreshing={refreshing}>
      <View style={styles.row}>
        <Text variant="displayMobile">Mi progreso</Text>
        <View style={styles.tag}>
          <Text variant="labelSm" color={colors.primary}>{`Semana ${week} de ${totalWeeks}`}</Text>
        </View>
      </View>
      <Text variant="bodyMd" color={colors.onSurfaceVariant}>{snap.conditionLabel}</Text>

      <View style={styles.row2}>
        <Card style={styles.half}>
          <View style={styles.row}>
            <Text variant="labelMd" color={colors.onSurfaceVariant}>Racha actual</Text>
            <MaterialIcons name="local-fire-department" size={20} color={colors.accent} />
          </View>
          <Text variant="monoLg">{`${streak.current} ${streak.current === 1 ? 'día' : 'días'}`}</Text>
          <Text variant="labelSm" color={colors.onSurfaceVariant}>{`Mejor marca: ${streak.best} ${streak.best === 1 ? 'día' : 'días'}`}</Text>
        </Card>
        <Card style={styles.half}>
          <View style={styles.row}>
            <Text variant="labelMd" color={colors.onSurfaceVariant}>Adherencia</Text>
            <MaterialIcons name="trending-up" size={20} color={colors.success} />
          </View>
          <Text variant="monoLg" color={colors.success}>{adh.rate === null ? '—' : `${Math.round(adh.rate * 100)}%`}</Text>
          <Text variant="labelSm" color={colors.onSurfaceVariant}>{`${adh.done} de ${adh.scheduled} sesiones (14 días)`}</Text>
        </Card>
      </View>

      <Card style={{ gap: spacing.sm }}>
        <View style={styles.row}>
          <Text variant="titleMd">Esta semana</Text>
          <Text variant="monoMd" color={colors.onSurfaceVariant}>{formatRange(monday, addDays(monday, 6))}</Text>
        </View>
        <View style={styles.week}>
          {days.map((d, i) => {
            const isToday = d.date === today;
            const bg =
              d.state === 'hecho' ? colors.successContainer : d.state === 'omitido' ? colors.errorContainer : d.state === 'parcial' ? colors.warningContainer : colors.surfaceLow;
            const fg =
              d.state === 'hecho' ? colors.onSuccessContainer : d.state === 'omitido' ? colors.onErrorContainer : d.state === 'parcial' ? colors.onWarningContainer : colors.onSurfaceVariant;
            const icon =
              d.state === 'hecho' ? 'check-circle' : d.state === 'omitido' ? 'cancel' : d.state === 'parcial' ? 'timelapse' : d.state === 'pendiente' ? 'radio-button-unchecked' : null;
            return (
              <View
                key={d.date}
                accessibilityLabel={`${LETTERS[i]}: ${d.state}`}
                style={[styles.day, { backgroundColor: bg }, isToday && { borderColor: colors.primary, borderWidth: 2 }]}
              >
                <Text variant="labelSm" color={fg}>{LETTERS[i]!}</Text>
                {icon ? <MaterialIcons name={icon} size={16} color={fg} /> : <Text variant="monoMd" color={fg}>—</Text>}
              </View>
            );
          })}
        </View>
      </Card>

      <Card style={{ gap: spacing.md }}>
        <Text variant="titleMd">Evolución dolor EVA</Text>
        {hasPain ? (
          <View style={styles.bars}>
            {pain.map((p) => (
              <View key={p.week} style={styles.barCol}>
                <Text variant="labelSm" color={colors.onSurfaceVariant}>{p.average === null ? '—' : p.average.toFixed(1)}</Text>
                <View
                  style={[
                    styles.bar,
                    { height: Math.max(4, ((p.average ?? 0) / 10) * 80) },
                    p.week === week ? { backgroundColor: colors.primary } : null,
                  ]}
                />
                <Text variant="labelSm" color={p.week === week ? colors.primary : colors.onSurfaceVariant}>{`Sem ${p.week}`}</Text>
              </View>
            ))}
          </View>
        ) : (
          <Text variant="bodyMd" color={colors.onSurfaceVariant}>Aún no hay registros de dolor. Se mostrarán cuando registres tus ejercicios.</Text>
        )}
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: spacing.sm },
  row2: { flexDirection: 'row', gap: spacing.sm },
  half: { flex: 1, gap: spacing.xs, justifyContent: 'space-between' },
  tag: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: radius.full, backgroundColor: colors.surfaceLow },
  week: { flexDirection: 'row', gap: spacing.xs },
  day: { flex: 1, alignItems: 'center', gap: 4, paddingVertical: 8, borderRadius: radius.sm, borderColor: 'transparent', borderWidth: 2 },
  bars: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-around',
    minHeight: 130,
    borderBottomWidth: 1,
    borderBottomColor: colors.outlineVariant,
    paddingBottom: spacing.sm,
  },
  barCol: { alignItems: 'center', justifyContent: 'flex-end', gap: 4, flex: 1 },
  bar: { width: 28, borderTopLeftRadius: 6, borderTopRightRadius: 6, backgroundColor: colors.warningContainer, borderWidth: 1, borderColor: colors.outlineVariant },
});
