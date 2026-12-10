import { CameraView, useCameraPermissions } from 'expo-camera';
import { useRef, useState } from 'react';
import { Linking, Pressable, StyleSheet, View } from 'react-native';
import { Brand } from '../src/components/Brand';
import { Button, Screen, Text, TextField } from '../src/components/ui';
import { RedeemError, redeemQr } from '../src/lib/device';
import { useAppState } from '../src/lib/appState';
import { radius, spacing, useTheme } from '../src/theme';

type Mode = 'inicio' | 'escanear' | 'manual';

const MSG_INVALID = 'Código inválido o vencido. Pide uno nuevo a tu tratante.';
const PRIVACY_URL = process.env.EXPO_PUBLIC_PRIVACY_URL;
const MSG_NETWORK = 'No pudimos conectarnos. Revisa tu internet e inténtalo de nuevo.';

export default function Vincular() {
  const { c } = useTheme();
  const { onLinked } = useAppState();
  const [permission, requestPermission] = useCameraPermissions();
  const [mode, setMode] = useState<Mode>('inicio');
  const [manual, setManual] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const scanned = useRef(false);

  async function redeem(value: string) {
    setBusy(true);
    setError(null);
    try {
      await redeemQr(value);
      onLinked();
    } catch (e) {
      setError(e instanceof RedeemError && e.kind === 'network' ? MSG_NETWORK : MSG_INVALID);
      setMode('inicio');
      scanned.current = false;
    } finally {
      setBusy(false);
    }
  }

  async function startScan() {
    setError(null);
    const granted = permission?.granted || (await requestPermission()).granted;
    if (!granted) {
      setError('Necesitamos la cámara para leer el código. Puedes ingresarlo manualmente.');
      return;
    }
    scanned.current = false;
    setMode('escanear');
  }

  if (mode === 'escanear') {
    return (
      <Screen scroll={false}>
        <Text variant="displayMd">Escanea el código</Text>
        <Text variant="bodyMd" color={c.textSoft}>
          Apunta la cámara al código QR que te mostró tu tratante.
        </Text>
        <View style={styles.cameraBox}>
          <CameraView
            style={StyleSheet.absoluteFill}
            facing="back"
            barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
            onBarcodeScanned={({ data }) => {
              if (scanned.current || busy) return;
              scanned.current = true;
              void redeem(data);
            }}
          />
        </View>
        <Button label="Cancelar" kind="secondary" onPress={() => setMode('inicio')} disabled={busy} />
      </Screen>
    );
  }

  return (
    <Screen>
      <View style={{ gap: spacing.sm, marginTop: spacing.lg }}>
        <Brand />
        <Text variant="displayMd" style={{ marginTop: spacing.md }}>Vincula tu celular</Text>
        <Text variant="bodyLg" color={c.textSoft}>
          Tu tratante te entregará un código QR. No necesitas crear cuenta ni dar datos personales.
        </Text>
      </View>

      {error ? (
        <View style={[styles.error, { backgroundColor: c.hotSoft, borderLeftColor: c.hot }]}>
          <Text variant="bodyMd" color={c.onHotSoft} accessibilityRole="alert">{error}</Text>
        </View>
      ) : null}

      {mode === 'manual' ? (
        <View style={{ gap: spacing.md }}>
          <TextField
            label="Código"
            value={manual}
            onChangeText={setManual}
            autoCapitalize="none"
            autoCorrect={false}
            placeholder="Pega aquí el código"
          />
          <Button label="Vincular" onPress={() => redeem(manual)} loading={busy} disabled={manual.trim().length === 0} />
          <Button label="Volver" kind="ghost" onPress={() => setMode('inicio')} disabled={busy} />
        </View>
      ) : (
        <View style={{ gap: spacing.md }}>
          <Button label="Escanear código" onPress={startScan} loading={busy} />
          <Button label="Ingresar código manualmente" kind="secondary" onPress={() => setMode('manual')} disabled={busy} />
        </View>
      )}

      {PRIVACY_URL ? (
        <Pressable accessibilityRole="link" accessibilityLabel="Privacidad" onPress={() => void Linking.openURL(PRIVACY_URL)} style={{ alignSelf: 'center', minHeight: 52, justifyContent: 'center' }}>
          <Text variant="labelSm" color={c.textSoft}>Privacidad</Text>
        </Pressable>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  cameraBox: {
    flex: 1,
    minHeight: 320,
    borderRadius: radius.xxl,
    overflow: 'hidden',
    backgroundColor: '#131B34',
  },
  error: { borderRadius: radius.lg, borderLeftWidth: 5, padding: spacing.md },
});
