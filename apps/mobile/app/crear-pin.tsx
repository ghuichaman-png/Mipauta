import { useState } from 'react';
import { View } from 'react-native';
import { Button, Screen, Text, TextField } from '../src/components/ui';
import { useAppState } from '../src/lib/appState';
import { isValidPin, setPin } from '../src/lib/pin';
import { scheduleDailyReminder } from '../src/lib/reminders';
import { colors, spacing } from '../src/theme';

export default function CrearPin() {
  const { onPinCreated } = useAppState();
  const [pin, setPinValue] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit() {
    if (!isValidPin(pin)) return setError('El PIN debe tener entre 4 y 6 dígitos.');
    if (pin !== confirm) return setError('Los PIN no coinciden.');
    setBusy(true);
    try {
      await setPin(pin);
      // Pide el permiso de notificaciones y deja el recordatorio diario a las 19:00 (se puede cambiar en Pauta).
      await scheduleDailyReminder();
      onPinCreated();
    } catch {
      setError('No pudimos guardar el PIN. Inténtalo de nuevo.');
      setBusy(false);
    }
  }

  return (
    <Screen>
      <View style={{ gap: spacing.sm, marginTop: spacing.lg }}>
        <Text variant="displayMobile">Crea tu PIN</Text>
        <Text variant="bodyLg" color={colors.onSurfaceVariant}>
          Protege tu pauta si otra persona toma tu celular. El PIN de 4 a 6 dígitos se guarda solo en este teléfono.
        </Text>
      </View>
      <TextField
        label="PIN"
        value={pin}
        onChangeText={(t) => setPinValue(t.replace(/\D/g, '').slice(0, 6))}
        keyboardType="number-pad"
        secureTextEntry
        maxLength={6}
        textContentType="oneTimeCode"
      />
      <TextField
        label="Repite el PIN"
        value={confirm}
        onChangeText={(t) => setConfirm(t.replace(/\D/g, '').slice(0, 6))}
        keyboardType="number-pad"
        secureTextEntry
        maxLength={6}
        textContentType="oneTimeCode"
      />
      {error ? <Text variant="bodyMd" color={colors.error} accessibilityRole="alert">{error}</Text> : null}
      <Button label="Guardar PIN" onPress={submit} loading={busy} disabled={pin.length < 4} />
    </Screen>
  );
}
