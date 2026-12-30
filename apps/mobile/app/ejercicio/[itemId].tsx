import { MaterialIcons } from '@expo/vector-icons';
import { formatDays, formatDose, itemsForDate, treatmentWeek, type Sensation } from '@app/shared';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { StatusBar } from 'expo-status-bar';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { EvaScale } from '../../src/components/EvaScale';
import { FigureDemo } from '../../src/components/FigureDemo';
import { HoldTimer } from '../../src/components/HoldTimer';
import { MediaPlayer } from '../../src/components/MediaPlayer';
import { PatientGate } from '../../src/components/PatientGate';
import { SeriesCounter } from '../../src/components/SeriesCounter';
import { Button, Screen, Text } from '../../src/components/ui';
import { doseParts } from '@app/shared';
import { usePatient } from '../../src/lib/patientData';
import type { Snapshot } from '../../src/lib/queries';
import { figureKey, takeGuidedSeries } from '../../src/lib/tecnica';
import { fonts, radius, spacing, TOUCH, useTheme } from '../../src/theme';

export default function Detalle() {
  const { itemId } = useLocalSearchParams<{ itemId: string }>();
  return <PatientGate>{(snap) => <DetalleContent snap={snap} itemId={String(itemId)} />}</PatientGate>;
}

function DetalleContent({ snap, itemId }: { snap: Snapshot; itemId: string }) {
  const router = useRouter();
  const { c } = useTheme();
  const { save } = usePatient();
  const item = snap.items.find((i) => i.id === itemId);
  const existing = snap.completions.find((c) => c.plan_item_id === itemId && c.session_date === snap.today);
  const [pain, setPain] = useState<number | null>(existing?.pain ?? null);
  const [seriesDone, setSeriesDone] = useState(0);
  const [demo, setDemo] = useState<'figura' | 'video'>('figura');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const lock = useRef(false); // evita doble toque

  // Al volver de "Hacer con la figura", las series hechas se suman al contador.
  const sets = item?.sets ?? 0;
  useFocusEffect(
    useCallback(() => {
      const n = takeGuidedSeries(itemId);
      if (n) setSeriesDone((d) => Math.min(sets, d + n));
    }, [itemId, sets]),
  );

  if (!item) {
    return (
      <Screen>
        <Text variant="displaySm">No encontramos este ejercicio</Text>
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

  const dose = doseParts(item);
  const serieLabel = item.sets ? `Serie ${Math.min(seriesDone + 1, item.sets)} de ${item.sets}` : undefined;
  const ink = c.onSignal;
  const figure = figureKey(item.exercise) !== null;
  const goTecnica = (modo: 'guia' | 'camara') => router.push({ pathname: '/tecnica/[itemId]', params: { itemId: item.id, modo, serie: String(seriesDone + 1) } });

  return (
    <Screen scroll={false} padded={false} background={c.signal}>
      <StatusBar style="dark" />
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <View style={styles.nav}>
          <Pressable accessibilityRole="button" accessibilityLabel="Volver a Mi rutina" onPress={() => router.back()} style={styles.back}>
            <MaterialIcons name="arrow-back" size={22} color={ink} />
            <Text variant="labelLg" color={ink}>Volver</Text>
          </Pressable>
          <View style={[styles.pill, { backgroundColor: c.ink }]}>
            <Text variant="labelSm" color={c.onInk}>{`Ejercicio ${index} de ${list.length}`}</Text>
          </View>
        </View>

        {figure ? (
          <View style={[styles.tabs, { backgroundColor: c.ink }]}>
            {(['figura', 'video'] as const).map((k) => (
              <Pressable
                key={k}
                accessibilityRole="button"
                accessibilityState={{ selected: demo === k }}
                onPress={() => setDemo(k)}
                style={[styles.tab, demo === k && { backgroundColor: c.onInk }]}
              >
                <Text variant="labelLg" color={demo === k ? c.ink : c.onInk}>{k === 'figura' ? 'Así se hace' : 'Video'}</Text>
              </Pressable>
            ))}
          </View>
        ) : null}
        {figure && demo === 'figura' ? <FigureDemo exercise={item.exercise} /> : <MediaPlayer exercise={item.exercise} label={serieLabel} />}

        <View style={{ gap: 4 }}>
          <Text variant="labelSm" color={ink}>
            {[`${snap.conditionLabel} · Sem. ${week}`, formatDays(item.schedule.days)].join(' · ')}
          </Text>
          <Text variant="displayMd" color={ink}>{item.exercise.title}</Text>
        </View>

        <View style={styles.dose}>
          <Text variant="displayHuge" color={ink} accessibilityLabel={`Dosis: ${formatDose(item)}`}>{dose.big}</Text>
          {dose.small ? <Text variant="labelMd" color={ink} style={{ paddingBottom: 14, flexShrink: 1 }}>{dose.small}</Text> : null}
        </View>

        {figure ? (
          <View style={{ gap: spacing.sm }}>
            <Button kind="dark" label="Hacer con la figura" onPress={() => goTecnica('guia')} />
            {item.exercise.camera_check ? <Button kind="secondary" label="Hacer con la cámara" onPress={() => goTecnica('camara')} /> : null}
          </View>
        ) : null}

        {item.sets ? <SeriesCounter sets={item.sets} done={seriesDone} onToggle={setSeriesDone} /> : null}
        {item.hold_seconds ? <HoldTimer seconds={item.hold_seconds} /> : null}

        {steps.length > 0 || item.exercise.description || item.notes ? (
          <View style={[styles.notes, { borderTopColor: c.ink }]}>
            <Text variant="labelLg" color={ink}>{snap.trainer ? `Indicaciones de ${trainer}` : 'Indicaciones de tu tratante'}</Text>
            {steps.map((st, i) => (
              <Text key={i} variant="bodyMd" color={ink}>{`${i + 1}. ${st}`}</Text>
            ))}
            {item.exercise.description ? <Text variant="bodyMd" color={ink}>{item.exercise.description}</Text> : null}
            {item.notes ? <Text variant="bodyMd" color={ink} style={{ fontFamily: fonts.bodySemi }}>{item.notes}</Text> : null}
          </View>
        ) : null}

        <EvaScale value={pain} onChange={setPain} disabled={saving || !scheduledToday} outline={c.ink} />
        <Text variant="labelMd" color={ink}>Detente si el dolor supera 5.</Text>
        {!scheduledToday ? <Text variant="bodyMd" color={ink}>Este ejercicio no está programado para hoy.</Text> : null}
        {error ? (
          <View style={[styles.error, { backgroundColor: c.ink }]} accessibilityRole="alert">
            <Text variant="bodyMd" color={c.onInk}>{error}</Text>
          </View>
        ) : null}
      </ScrollView>

      <View style={styles.footer}>
        <Button
          kind="dark"
          label={existing?.status === 'hecho' ? 'Actualizar registro' : 'Terminar ejercicio'}
          onPress={complete}
          loading={saving}
          disabled={!scheduledToday}
        />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { padding: spacing.pageMargin, paddingBottom: spacing.lg, gap: spacing.md },
  nav: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  back: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: TOUCH, paddingRight: spacing.sm },
  pill: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: radius.full },
  tabs: { flexDirection: 'row', alignSelf: 'flex-start', borderRadius: radius.full, padding: 4 },
  tab: { minHeight: TOUCH, justifyContent: 'center', paddingHorizontal: 18, borderRadius: radius.full },
  dose: { flexDirection: 'row', alignItems: 'flex-end', gap: 12 },
  notes: { gap: spacing.sm, borderTopWidth: 2, paddingTop: spacing.md },
  error: { borderRadius: radius.md, padding: spacing.sm },
  footer: { padding: 12 },
});
