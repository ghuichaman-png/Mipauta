import { formatDays } from '@app/shared';
import { MaterialIcons } from '@expo/vector-icons';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Alert, Pressable, StyleSheet, Switch, View } from 'react-native';
import { MediaThumb } from '../../src/components/MediaThumb';
import { Button, Card, Screen, Text } from '../../src/components/ui';
import { doseParts } from '@app/shared';
import { useAppState } from '../../src/lib/appState';
import { formatLongDate } from '../../src/lib/dates';
import { hasPin } from '../../src/lib/pin';
import { visibleItems } from '../../src/lib/vigencia';
import { usePatient } from '../../src/lib/patientData';
import {
  cancelReminder,
  DEFAULT_REMINDER,
  formatTime,
  getReminderTime,
  scheduleDailyReminder,
  type ReminderTime,
} from '../../src/lib/reminders';
import { radius, spacing, TOUCH, useTheme } from '../../src/theme';

function Stepper({ label, value, onMinus, onPlus }: { label: string; value: string; onMinus: () => void; onPlus: () => void }) {
  const { c } = useTheme();
  return (
    <View style={styles.stepper}>
      <Pressable accessibilityRole="button" accessibilityLabel={`Menos ${label}`} onPress={onMinus} style={[styles.stepBtn, { borderColor: c.line }]}>
        <MaterialIcons name="remove" size={22} color={c.text} />
      </Pressable>
      <Text variant="displaySm" style={{ minWidth: 48, textAlign: 'center' }}>{value}</Text>
      <Pressable accessibilityRole="button" accessibilityLabel={`Más ${label}`} onPress={onPlus} style={[styles.stepBtn, { borderColor: c.line }]}>
        <MaterialIcons name="add" size={22} color={c.text} />
      </Pressable>
    </View>
  );
}

export default function Pauta() {
  const router = useRouter();
  const { c } = useTheme();
  const { state, refreshing, reload } = usePatient();
  const { unlink } = useAppState();
  const [time, setTime] = useState<ReminderTime>(DEFAULT_REMINDER);
  const [enabled, setEnabled] = useState(false);
  const [pinOn, setPinOn] = useState(false);
  const [note, setNote] = useState<string | null>(null);

  useEffect(() => {
    getReminderTime()
      .then((t) => {
        if (t) {
          setTime(t);
          setEnabled(true);
        }
      })
      .catch(() => undefined);
  }, []);

  // Se relee al volver de crear o quitar el PIN.
  useFocusEffect(
    useCallback(() => {
      hasPin().then(setPinOn).catch(() => undefined);
    }, []),
  );

  async function apply(next: ReminderTime) {
    setTime(next);
    const ok = await scheduleDailyReminder(next);
    setNote(ok ? null : 'No pudimos activar el recordatorio. Revisa el permiso de notificaciones del celular.');
    setEnabled(ok);
  }

  // Cambiar la hora solo reprograma si el recordatorio está activo.
  async function change(next: ReminderTime) {
    if (enabled) await apply(next);
    else setTime(next);
  }

  async function toggle(on: boolean) {
    if (!on) {
      await cancelReminder();
      setEnabled(false);
      setNote(null);
      return;
    }
    await apply(time);
  }

  function confirmUnlink() {
    Alert.alert(
      'Desvincular este celular',
      'Se borrarán el PIN y la vinculación de este teléfono. Necesitarás un código nuevo de tu tratante para volver a usar la app.',
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Desvincular',
          style: 'destructive',
          onPress: () => {
            void (async () => {
              await cancelReminder();
              await unlink();
            })();
          },
        },
      ],
    );
  }

  const snap = state.status === 'ready' ? state.snapshot : null;

  return (
    <Screen onRefresh={reload} refreshing={refreshing} tabBar>
      <Text variant="displayMd">Mi pauta</Text>

      {snap ? (
        <>
          <Text variant="bodyMd" color={c.textSoft}>
            {[snap.conditionLabel, snap.trainer ? `Tratante: ${snap.trainer}` : null].filter(Boolean).join(' · ')}
          </Text>
          <Text variant="labelMd" color={c.textSoft}>
            {`Del ${formatLongDate(snap.plan.start_date).toLowerCase()} al ${formatLongDate(snap.plan.end_date).toLowerCase()}`}
          </Text>
          <View>
            {visibleItems(snap.items, snap.today).map((item) => {
              const dose = doseParts(item);
              return (
                <Pressable
                  key={item.id}
                  accessibilityRole="button"
                  accessibilityLabel={`${item.exercise.title}, ${dose.big}, ${formatDays(item.schedule.days)}`}
                  onPress={() => router.push({ pathname: '/ejercicio/[itemId]', params: { itemId: item.id } })}
                  style={[styles.item, { borderBottomColor: c.surface2 }]}
                >
                  <MediaThumb exercise={item.exercise} height={57} tone="todo" style={{ borderRadius: 10, backgroundColor: c.surface }} />
                  <Text variant="displayMd" style={styles.dose}>{dose.big}</Text>
                  <View style={{ flex: 1 }}>
                    <Text variant="titleMd" numberOfLines={2}>{item.exercise.title}</Text>
                    <Text variant="labelSm" color={c.textSoft}>{formatDays(item.schedule.days)}</Text>
                  </View>
                </Pressable>
              );
            })}
          </View>
        </>
      ) : state.status === 'loading' ? null : (
        <Text variant="bodyMd" color={c.textSoft}>
          {state.status === 'error' ? 'No pudimos cargar tu pauta. Desliza hacia abajo para reintentar.' : 'No tienes una pauta vigente. Consulta a tu tratante.'}
        </Text>
      )}

      <Card style={{ gap: spacing.md, marginTop: spacing.md }}>
        <Text variant="labelLg">Recordatorio diario</Text>
        <View style={styles.row}>
          <Text variant="bodyMd" color={c.textSoft} style={{ flex: 1 }}>
            {enabled ? `Te avisaremos todos los días a las ${formatTime(time)}` : 'Activa un aviso diario para tu pauta'}
          </Text>
          <Switch
            value={enabled}
            onValueChange={(v) => void toggle(v)}
            trackColor={{ true: c.signal, false: c.line }}
            thumbColor="#FFFFFF"
            accessibilityLabel="Recordatorio diario"
          />
        </View>
        <View style={styles.row}>
          <Stepper
            label="hora"
            value={String(time.hour).padStart(2, '0')}
            onMinus={() => void change({ ...time, hour: (time.hour + 23) % 24 })}
            onPlus={() => void change({ ...time, hour: (time.hour + 1) % 24 })}
          />
          <Text variant="displaySm">:</Text>
          <Stepper
            label="minutos"
            value={String(time.minute).padStart(2, '0')}
            onMinus={() => void change({ ...time, minute: (time.minute + 55) % 60 })}
            onPlus={() => void change({ ...time, minute: (time.minute + 5) % 60 })}
          />
        </View>
        {note ? <Text variant="bodyMd" color={c.hotText} accessibilityRole="alert">{note}</Text> : null}
      </Card>

      <View style={styles.row}>
        <Text variant="labelLg" style={{ flex: 1 }}>Proteger la app con PIN</Text>
        <Switch
          value={pinOn}
          onValueChange={(on) => router.push(on ? '/activar-pin' : '/quitar-pin')}
          trackColor={{ true: c.signal, false: c.line }}
          thumbColor="#FFFFFF"
          accessibilityLabel="Proteger la app con PIN"
        />
      </View>

      <Button label="Desvincular este celular" kind="secondary" onPress={confirmUnlink} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  stepBtn: {
    width: TOUCH,
    height: TOUCH,
    borderRadius: radius.md,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  item: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 8, borderBottomWidth: 1.5 },
  dose: { minWidth: 82 },
});
