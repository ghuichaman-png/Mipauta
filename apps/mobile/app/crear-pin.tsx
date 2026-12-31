import { useState } from 'react';
import { View } from 'react-native';
import { Brand } from '../src/components/Brand';
import { CreatePin } from '../src/components/CreatePin';
import { Button, Screen, Text } from '../src/components/ui';
import { useAppState } from '../src/lib/appState';
import { getReminderTime, scheduleDailyReminder } from '../src/lib/reminders';
import { spacing, useTheme } from '../src/theme';

/** Primera vez tras vincular: ofrece el PIN, que es opcional. */
export default function CrearPin() {
  const { c } = useTheme();
  const { onPinCreated, onPinSkipped } = useAppState();
  const [creating, setCreating] = useState(false);
  const [busy, setBusy] = useState(false);

  // Pide el permiso de notificaciones y deja el recordatorio diario a las 19:00 (se puede cambiar en Mi pauta).
  async function firstReminder() {
    if (!(await getReminderTime().catch(() => null))) await scheduleDailyReminder();
  }

  async function skip() {
    setBusy(true);
    await firstReminder();
    await onPinSkipped();
  }

  if (creating) {
    return (
      <CreatePin
        onCancel={() => setCreating(false)}
        onCreated={async () => {
          await firstReminder();
          onPinCreated();
        }}
      />
    );
  }

  return (
    <Screen>
      <View style={{ alignItems: 'center', gap: spacing.sm, marginTop: spacing.lg, marginBottom: spacing.lg }}>
        <Brand />
        <Text variant="titleMd" style={{ textAlign: 'center' }}>¿Quieres usar un PIN?</Text>
        <Text variant="bodyMd" color={c.textSoft} style={{ textAlign: 'center' }}>
          Protege tu pauta y tus registros si otra persona usa tu celular.
        </Text>
      </View>
      <Button label="Crear PIN" onPress={() => setCreating(true)} disabled={busy} />
      <Button label="Ahora no" kind="secondary" onPress={() => void skip()} loading={busy} />
      <Text variant="labelMd" color={c.textSoft} style={{ textAlign: 'center' }}>Puedes cambiarlo cuando quieras en Mi pauta.</Text>
    </Screen>
  );
}
