import * as Updates from 'expo-updates';
import { useEffect, useRef, useState } from 'react';
import { AppState, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { radius, spacing, useTheme } from '../theme';
import { Button, Text } from './ui';
import { TAB_BAR_SPACE } from './ui/Screen';

const RECHECK_MS = 30 * 60 * 1000;

/**
 * Aviso de versión nueva. Al abrir la app, expo-updates busca y descarga sola la actualización; aquí se vuelve a
 * buscar cuando la persona regresa a la app. El aviso sale con la descarga lista y solo en las pestañas, nunca en
 * medio de un ejercicio. "Más tarde" la deja para la próxima vez que se abra la app.
 */
export function UpdateBanner() {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const { isUpdatePending } = Updates.useUpdates();
  const [hidden, setHidden] = useState(false);
  const [restarting, setRestarting] = useState(false);
  const lastCheck = useRef(Date.now());

  useEffect(() => {
    if (!Updates.isEnabled) return;
    const sub = AppState.addEventListener('change', (state) => {
      if (state !== 'active' || Date.now() - lastCheck.current < RECHECK_MS) return;
      lastCheck.current = Date.now();
      Updates.checkForUpdateAsync()
        .then((r) => (r.isAvailable ? Updates.fetchUpdateAsync() : undefined))
        .catch(() => undefined); // sin conexión: se intenta de nuevo más adelante
    });
    return () => sub.remove();
  }, []);

  if (!isUpdatePending || hidden) return null;

  async function restart() {
    setRestarting(true);
    try {
      await Updates.reloadAsync();
    } catch {
      setHidden(true); // igual se aplica al volver a abrir la app
    }
  }

  return (
    <View
      style={[styles.card, { bottom: TAB_BAR_SPACE - 20 + insets.bottom, backgroundColor: c.ink, borderColor: c.line }]}
      accessibilityLiveRegion="polite"
    >
      <Text variant="labelLg" color={c.onInk}>Hay una nueva versión de MiPauta</Text>
      <Text variant="bodyMd" color={c.onInkSoft}>Ya está descargada. La app se reinicia y te pide tu PIN.</Text>
      <View style={styles.actions}>
        <Button label="Actualizar ahora" onPress={restart} loading={restarting} style={{ flex: 1 }} />
        <Button kind="dark" label="Más tarde" onPress={() => setHidden(true)} disabled={restarting} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { position: 'absolute', left: 10, right: 10, gap: spacing.sm, padding: spacing.md, borderRadius: radius.xxl, borderWidth: 1, elevation: 10 },
  actions: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.xs },
});
