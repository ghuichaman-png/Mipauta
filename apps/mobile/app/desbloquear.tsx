import { useEffect, useState } from 'react';
import { Alert, View } from 'react-native';
import { Brand } from '../src/components/Brand';
import { PinDots, PinPad } from '../src/components/PinPad';
import { Button, Screen, Text } from '../src/components/ui';
import { useAppState } from '../src/lib/appState';
import { lockRemainingMs, verifyPin } from '../src/lib/pin';
import { spacing, useTheme } from '../src/theme';

export default function Desbloquear() {
  const { c } = useTheme();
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
      <View style={{ alignItems: 'center', gap: spacing.sm, marginTop: spacing.lg }}>
        <Brand />
        <Text variant="bodyMd" color={c.textSoft} style={{ textAlign: 'center' }}>Ingresa tu PIN para ver tu pauta</Text>
      </View>
      <PinDots length={pin.length} />
      {lockedMs > 0 ? (
        <Text variant="bodyMd" color={c.hotText} accessibilityRole="alert" style={{ textAlign: 'center' }}>
          Demasiados intentos. Espera {seconds} s para volver a intentar.
        </Text>
      ) : error ? (
        <Text variant="bodyMd" color={c.hotText} accessibilityRole="alert" style={{ textAlign: 'center' }}>{error}</Text>
      ) : null}
      <PinPad value={pin} onChange={setPin} disabled={lockedMs > 0 || busy} action={{ label: 'Olvidé mi PIN', onPress: forgot }} />
      <Button label="Entrar" onPress={submit} loading={busy} disabled={pin.length < 4 || lockedMs > 0} />
    </Screen>
  );
}
