import { useEffect, useState, type ReactNode } from 'react';
import { Alert, View } from 'react-native';
import { useAppState } from '../lib/appState';
import { lockRemainingMs, verifyPin } from '../lib/pin';
import { spacing, useTheme } from '../theme';
import { Brand } from './Brand';
import { PinDots, PinPad } from './PinPad';
import { Button, Screen, Text } from './ui';

/** Pide el PIN actual (abrir la app o quitar el PIN), con el mismo límite de intentos y "Olvidé mi PIN". */
export function EnterPin({
  message,
  submitLabel,
  onOk,
  children,
}: {
  message: string;
  submitLabel: string;
  onOk: () => void | Promise<void>;
  children?: ReactNode;
}) {
  const { c } = useTheme();
  const { unlink } = useAppState();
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
      if (r.ok) return await onOk();
      setPin('');
      if (r.lockedMs > 0) setLockedMs(r.lockedMs);
      else setError(`PIN incorrecto. Te quedan ${r.remaining} ${r.remaining === 1 ? 'intento' : 'intentos'}.`);
    } catch {
      setPin('');
      setError('Algo falló. Inténtalo de nuevo.');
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
        <Text variant="bodyMd" color={c.textSoft} style={{ textAlign: 'center' }}>{message}</Text>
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
      <Button label={submitLabel} onPress={submit} loading={busy} disabled={pin.length < 4 || lockedMs > 0} />
      {children}
    </Screen>
  );
}
