import { useState } from 'react';
import { View } from 'react-native';
import { isValidPin, setPin } from '../lib/pin';
import { spacing, useTheme } from '../theme';
import { Brand } from './Brand';
import { PinDots, PinPad } from './PinPad';
import { Button, Screen, Text } from './ui';

/** Crear el PIN: escribirlo y repetirlo. `onCancel` vuelve atrás sin guardar nada. */
export function CreatePin({ onCreated, onCancel }: { onCreated: () => void | Promise<void>; onCancel: () => void }) {
  const { c } = useTheme();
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

  function back() {
    if (step === 'crear') return onCancel();
    setStep('crear');
    setConfirm('');
    setError(null);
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
      await onCreated();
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
          El PIN de 4 a 6 dígitos se guarda solo en este teléfono.
        </Text>
      </View>
      <PinDots length={current.length} />
      {error ? <Text variant="bodyMd" color={c.hotText} accessibilityRole="alert" style={{ textAlign: 'center' }}>{error}</Text> : null}
      <PinPad
        value={current}
        onChange={(v) => (step === 'crear' ? setPinValue(v) : setConfirm(v))}
        disabled={busy}
        action={busy ? undefined : { label: 'Volver', onPress: back }}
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
