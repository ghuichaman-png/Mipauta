import { adherence, currentStreak, treatmentWeek, weekStatus, weeklyPainAverages } from '@app/shared';
import { StyleSheet, View } from 'react-native';
import { PatientGate } from '../../src/components/PatientGate';
import { Screen, Text } from '../../src/components/ui';
import { addDays, formatShortDate, mondayOf } from '../../src/lib/dates';
import { usePatient } from '../../src/lib/patientData';
import { adherenceWindowStart, toShared, type Snapshot } from '../../src/lib/queries';
import { fonts, spacing, useTheme } from '../../src/theme';

const BAR_MAX = 84;

export default function Progreso() {
  const { refreshing, reload } = usePatient();
  return (
    <PatientGate>{(snap) => <ProgresoContent snap={snap} refreshing={refreshing} reload={reload} />}</PatientGate>
  );
}

/** Decimal con coma: 3,1 */
function dec(n: number): string {
  return n.toFixed(1).replace('.', ',');
}

function ProgresoContent({ snap, refreshing, reload }: { snap: Snapshot; refreshing: boolean; reload: () => Promise<void> }) {
  const { c } = useTheme();
  const completions = snap.completions.map(toShared);
  const { today, plan, items } = snap;
  const week = treatmentWeek(plan.start_date, today) ?? 1;
  const streak = currentStreak(items, completions, today, plan.start_date);

  // Hoy con ejercicios pendientes no cuenta todavía en la adherencia de 14 días.
  const todayPending = weekStatus(items, completions, mondayOf(today), today).find((d) => d.date === today)?.state;
  const adhEnd = todayPending === 'pendiente' || todayPending === 'parcial' ? addDays(today, -1) : today;
  const adhStart = adherenceWindowStart(plan.start_date, today);
  const adh = adhEnd < adhStart ? { scheduled: 0, done: 0, rate: null } : adherence(items, completions, adhStart, adhEnd);
  const pct = adh.rate === null ? null : Math.round(adh.rate * 100);

  // Cambio contra la semana anterior: últimos 7 días vs los 7 previos (solo si ambos tienen sesiones programadas).
  const lastStart = addDays(adhEnd, -6) < plan.start_date ? plan.start_date : addDays(adhEnd, -6);
  const prevEnd = addDays(adhEnd, -7);
  const prevStart = addDays(adhEnd, -13) < plan.start_date ? plan.start_date : addDays(adhEnd, -13);
  const last7 = adhEnd < lastStart ? null : adherence(items, completions, lastStart, adhEnd).rate;
  const prev7 = prevEnd < prevStart ? null : adherence(items, completions, prevStart, prevEnd).rate;
  const delta = last7 !== null && prev7 !== null ? Math.round((last7 - prev7) * 100) : null;

  // 14 días como barras: hecho = alta, parcial = media, el resto = marca baja.
  const start14 = addDays(today, -13);
  const days = [...weekStatus(items, completions, start14, today), ...weekStatus(items, completions, addDays(start14, 7), today)].map((d) =>
    d.date < plan.start_date || d.date > plan.end_date ? { ...d, state: 'descanso' as const } : d,
  );

  const pain = weeklyPainAverages(completions, plan.start_date, today);
  const painNow = pain.find((p) => p.week === week)?.average ?? null;
  const painPrev = pain.find((p) => p.week === week - 1)?.average ?? null;

  return (
    <Screen onRefresh={reload} refreshing={refreshing} padded={false} tabBar>
      <View style={styles.pad}>
        <Text variant="labelMd" color={c.textSoft}>{`${snap.conditionLabel} · Semana ${week}`}</Text>
        <Text variant="displayMd" style={{ marginTop: 4 }}>Mi progreso</Text>
        <Text variant="labelMd" color={c.textSoft} style={{ marginTop: spacing.md }}>Últimos 14 días</Text>

        <View
          style={styles.pct}
          accessible
          accessibilityLabel={pct === null ? 'Adherencia sin sesiones programadas' : `Adherencia ${pct} por ciento`}
        >
          <Text variant="displayHuge" color={c.goText} style={{ fontSize: 170, lineHeight: 165 }}>{pct === null ? '—' : String(pct)}</Text>
          {pct !== null ? (
            <Text variant="displayLg" color={c.goText} style={{ marginTop: 14 }}>%</Text>
          ) : null}
        </View>
        <Text variant="bodyMd" color={c.textSoft} style={{ fontFamily: fonts.bodySemi }}>
          {adh.scheduled > 0 ? `${adh.done} de ${adh.scheduled} sesiones. ` : 'Aún no hay sesiones que contar. '}
          {delta === null ? null : delta === 0 ? (
            'Igual que la semana pasada.'
          ) : (
            <>
              <Text variant="bodyMd" color={c.goText} style={{ fontFamily: fonts.bodyBold }}>
                {`${delta > 0 ? '+' : '−'}${Math.abs(delta)} ${Math.abs(delta) === 1 ? 'punto' : 'puntos'}`}
              </Text>
              {' desde la semana pasada.'}
            </>
          )}
        </Text>

        <View style={styles.board} accessibilityLabel="Últimos 14 días">
          {days.map((d) => {
            const h = d.state === 'hecho' ? BAR_MAX : d.state === 'parcial' ? BAR_MAX / 2 : 10;
            const on = d.state === 'hecho' || d.state === 'parcial';
            return <View key={d.date} style={[styles.bar, { height: h, backgroundColor: on ? c.go : c.surface2 }]} />;
          })}
        </View>
        <View style={styles.boardLabels}>
          <Text variant="labelSm" color={c.textSoft}>{formatShortDate(start14)}</Text>
          <Text variant="labelSm" color={c.textSoft}>hoy</Text>
        </View>

        <View style={[styles.two, { borderTopColor: c.surface2 }]}>
          <View style={styles.cell} accessible accessibilityLabel={`${streak.current} días seguidos`}>
            <Text variant="displayLg">{String(streak.current)}</Text>
            <Text variant="labelSm" color={c.textSoft}>{streak.current === 1 ? 'día seguido' : 'días seguidos'}</Text>
          </View>
          <View
            style={styles.cell}
            accessible
            accessibilityLabel={painNow === null ? 'Sin registros de dolor esta semana' : `Dolor promedio ${dec(painNow)}`}
          >
            <Text variant="displayLg" color={c.signal}>{painNow === null ? '—' : dec(painNow)}</Text>
            <Text variant="labelSm" color={c.textSoft}>
              {painNow === null ? 'dolor promedio, sin registros' : painPrev === null ? 'dolor promedio' : `dolor promedio, era ${dec(painPrev)}`}
            </Text>
          </View>
        </View>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  pad: { paddingHorizontal: spacing.pageMargin, paddingTop: spacing.sm, gap: 4 },
  pct: { flexDirection: 'row', alignItems: 'flex-start', marginTop: 4 },
  board: { flexDirection: 'row', alignItems: 'flex-end', gap: 3, height: BAR_MAX, marginTop: spacing.md },
  bar: { flex: 1, borderRadius: 3 },
  boardLabels: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 6 },
  two: { flexDirection: 'row', marginTop: spacing.md, borderTopWidth: 2, paddingTop: 12 },
  cell: { flex: 1 },
});
