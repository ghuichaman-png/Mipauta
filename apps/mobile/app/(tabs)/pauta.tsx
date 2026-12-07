import { formatDays, formatDose } from '@app/shared';
import { MaterialIcons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Alert, Pressable, StyleSheet, Switch, View } from 'react-native';
import { Button, Card, Screen, Text } from '../../src/components/ui';
import { useAppState } from '../../src/lib/appState';
import { formatLongDate } from '../../src/lib/dates';
import { usePatient } from '../../src/lib/patientData';
import {
  cancelReminder,
  DEFAULT_REMINDER,
  formatTime,
  getReminderTime,
  scheduleDailyReminder,
  type ReminderTime,
} from '../../src/lib/reminders';
import { colors, radius, spacing } from '../../src/theme';

function Stepper({ label, value, onMinus, onPlus }: { label: string; value: string; onMinus: () => void; onPlus: () => void }) {
  return (
    <View style={styles.stepper}>
      <Pressable accessibilityRole="button" accessibilityLabel={`Menos ${label}`} onPress={onMinus} style={styles.stepBtn}>
        <MaterialIcons name="remove" size={20} color={colors.primary} />
      </Pressable>
      <Text variant="monoLg" style={{ minWidth: 48, textAlign: 'center' }}>{value}</Text>
      <Pressable accessibilityRole="button" accessibilityLabel={`Más ${label}`} onPress={onPlus} style={styles.stepBtn}>
        <MaterialIcons name="add" size={20} color={colors.primary} />
      </Pressable>
    </View>
  );
}

export default function Pauta() {
  const router = useRouter();
  const { state, refreshing, reload } = usePatient();
  const { unlink } = useAppState();
  const [time, setTime] = useState<ReminderTime>(DEFAULT_REMINDER);
  const [enabled, setEnabled] = useState(false);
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
    <Screen onRefresh={reload} refreshing={refreshing}>
      <Text variant="displayMobile">Mi pauta</Text>

      {snap ? (
        <>
          <Text variant="bodyMd" color={colors.onSurfaceVariant}>
            {[snap.conditionLabel, snap.trainer ? `Tratante: ${snap.trainer}` : null].filter(Boolean).join(' · ')}
          </Text>
          <Text variant="labelMd" color={colors.onSurfaceVariant}>
            {`Del ${formatLongDate(snap.plan.start_date).toLowerCase()} al ${formatLongDate(snap.plan.end_date).toLowerCase()}`}
          </Text>
          {snap.items.map((item) => (
            <Pressable
              key={item.id}
              accessibilityRole="button"
              onPress={() => router.push({ pathname: '/ejercicio/[itemId]', params: { itemId: item.id } })}
            >
              <Card style={{ gap: spacing.xs }}>
                <Text variant="titleMd">{item.exercise.title}</Text>
                <Text variant="monoMd" color={colors.onSurfaceVariant}>{formatDose(item)}</Text>
                <Text variant="labelMd" color={colors.onSurfaceVariant}>{formatDays(item.schedule.days)}</Text>
              </Card>
            </Pressable>
          ))}
        </>
      ) : state.status === 'loading' ? null : (
        <Text variant="bodyMd" color={colors.onSurfaceVariant}>
          {state.status === 'error' ? 'No pudimos cargar tu pauta. Desliza hacia abajo para reintentar.' : 'No tienes una pauta vigente. Consulta a tu tratante.'}
        </Text>
      )}

      <Card style={{ gap: spacing.md, marginTop: spacing.md }}>
        <Text variant="titleMd">Recordatorio diario</Text>
        <View style={styles.row}>
          <Text variant="bodyMd" color={colors.onSurfaceVariant} style={{ flex: 1 }}>
            {enabled ? `Te avisaremos todos los días a las ${formatTime(time)}` : 'Activa un aviso diario para tu pauta'}
          </Text>
          <Switch
            value={enabled}
            onValueChange={(v) => void toggle(v)}
            trackColor={{ true: colors.primary, false: colors.outlineVariant }}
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
          <Text variant="monoLg">:</Text>
          <Stepper
            label="minutos"
            value={String(time.minute).padStart(2, '0')}
            onMinus={() => void change({ ...time, minute: (time.minute + 55) % 60 })}
            onPlus={() => void change({ ...time, minute: (time.minute + 5) % 60 })}
          />
        </View>
        {note ? <Text variant="bodyMd" color={colors.error} accessibilityRole="alert">{note}</Text> : null}
      </Card>

      <Button label="Desvincular este celular" kind="secondary" onPress={confirmUnlink} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  stepBtn: {
    width: 44,
    height: 44,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.outlineVariant,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
