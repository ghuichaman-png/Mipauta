import { useEffect, useState } from 'react';
import { Alert, View } from 'react-native';
import { Button, Screen, Text, TextField } from '../src/components/ui';
import { useAppState } from '../src/lib/appState';
import { lockRemainingMs, verifyPin } from '../src/lib/pin';
import { colors, spacing } from '../src/theme';

export default function Desbloquear() {
  const { onUnlocked, unlink } = useAppState();
  const [pin, setPin] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [lockedMs, setLockedMs] = useState(0);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    lockRemainingMs().then(setLockedMs).catch(() => undefined);
  }, []);

  useEffect(() => {
    if (lockedMs <= 0) return;
    const t = setInterval(() => setLockedMs((ms) => Math.max(0, ms - 1000)), 1000);
    return () => clearInterval(t);
  }, [lockedMs > 0]); // eslint-disable-line react-hooks/exhaustive-deps

  async function submit() {
    setBusy(true);
    setError(null);
    try {
      const r = await verifyPin(pin);
      if (r.ok) return onUnlocked();
      setPin('');
      if (r.lockedMs > 0) setLockedMs(r.lockedMs);
      else setError(`PIN incorrecto. Te quedan ${r.remaining} ${r.remaining === 1 ? 'intento' : 'intentos'}.`);
    } finally {
      setBusy(false);
    }
  }

  function forgot() {
    Alert.alert(
      'Olvidé mi PIN',
      'Para crear un PIN nuevo debes desvincular este celular y pedir un código nuevo a tu tratante.',
      [
        { text: 'Cancelar', style: 'cancel' },
        { text: 'Desvincular', style: 'destructive', onPress: () => void unlink() },
      ],
    );
  }

  const seconds = Math.ceil(lockedMs / 1000);
  return (
    <Screen>
      <View style={{ gap: spacing.sm, marginTop: spacing.lg }}>
        <Text variant="displayMobile">Ingresa tu PIN</Text>
        <Text variant="bodyLg" color={colors.onSurfaceVariant}>Tu pauta está protegida.</Text>
      </View>
      <TextField
        label="PIN"
        value={pin}
        onChangeText={(t) => setPin(t.replace(/\D/g, '').slice(0, 6))}
        keyboardType="number-pad"
        secureTextEntry
        maxLength={6}
        autoFocus
        editable={lockedMs <= 0}
        onSubmitEditing={() => pin.length >= 4 && lockedMs <= 0 && void submit()}
      />
      {lockedMs > 0 ? (
        <Text variant="bodyMd" color={colors.error} accessibilityRole="alert">
          Demasiados intentos. Espera {seconds} s para volver a intentar.
        </Text>
      ) : error ? (
        <Text variant="bodyMd" color={colors.error} accessibilityRole="alert">{error}</Text>
      ) : null}
      <Button label="Entrar" onPress={submit} loading={busy} disabled={pin.length < 4 || lockedMs > 0} />
      <Button label="Olvidé mi PIN" kind="ghost" onPress={forgot} />
    </Screen>
  );
}
