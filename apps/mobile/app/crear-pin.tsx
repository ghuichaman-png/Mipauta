import { useState } from 'react';
import { View } from 'react-native';
import { Brand } from '../src/components/Brand';
import { PinDots, PinPad } from '../src/components/PinPad';
import { Button, Screen, Text } from '../src/components/ui';
import { useAppState } from '../src/lib/appState';
import { isValidPin, setPin } from '../src/lib/pin';
import { scheduleDailyReminder } from '../src/lib/reminders';
import { spacing, useTheme } from '../src/theme';

export default function CrearPin() {
  const { c } = useTheme();
  const { onPinCreated } = useAppState();
  const [pin, setPinValue] = useState('');
  const [confirm, setConfirm] = useState('');
  const [step, setStep] = useState<'crear' | 'repetir'>('crear');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const current = step === 'crear' ? pin : confirm;

  function next() {
    if (!isValidPin(pin)) return setError('El PIN debe tener entre 4 y 6 dígitos.');
    setError(null);
    setStep('repetir');
  }

  async function submit() {
    if (!isValidPin(pin)) return setError('El PIN debe tener entre 4 y 6 dígitos.');
    if (pin !== confirm) {
      setConfirm('');
      return setError('Los PIN no coinciden.');
    }
    setBusy(true);
    try {
      await setPin(pin);
      // Pide el permiso de notificaciones y deja el recordatorio diario a las 19:00 (se puede cambiar en Mi pauta).
      await scheduleDailyReminder();
      onPinCreated();
    } catch {
      setError('No pudimos guardar el PIN. Inténtalo de nuevo.');
      setBusy(false);
    }
  }

  return (
    <Screen>
      <View style={{ alignItems: 'center', gap: spacing.sm, marginTop: spacing.lg }}>
        <Brand />
        <Text variant="titleMd" style={{ textAlign: 'center' }}>{step === 'crear' ? 'Crea tu PIN' : 'Repite tu PIN'}</Text>
        <Text variant="bodyMd" color={c.textSoft} style={{ textAlign: 'center' }}>
          Protege tu pauta si otra persona toma tu celular. El PIN de 4 a 6 dígitos se guarda solo en este teléfono.
        </Text>
      </View>
      <PinDots length={current.length} />
      {error ? <Text variant="bodyMd" color={c.hotText} accessibilityRole="alert" style={{ textAlign: 'center' }}>{error}</Text> : null}
      <PinPad
        value={current}
        onChange={(v) => (step === 'crear' ? setPinValue(v) : setConfirm(v))}
        disabled={busy}
        action={step === 'repetir' ? { label: 'Volver', onPress: () => { setStep('crear'); setConfirm(''); setError(null); } } : undefined}
      />
      <Button
        label={step === 'crear' ? 'Continuar' : 'Guardar PIN'}
        onPress={step === 'crear' ? next : submit}
        loading={busy}
        disabled={current.length < 4}
      />
    </Screen>
  );
}
