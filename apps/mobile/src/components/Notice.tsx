import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { radius, spacing, useTheme } from '../theme';
import { Text } from './ui';

const VISIBLE_MS = 3500;

/** Aviso breve que se va solo. Flota sobre lo que viene debajo: no ocupa espacio ni bloquea toques. */
export function Notice({ text }: { text: string }) {
  const { c } = useTheme();
  const [visible, setVisible] = useState(true);
  useEffect(() => {
    const t = setTimeout(() => setVisible(false), VISIBLE_MS);
    return () => clearTimeout(t);
  }, []);
  if (!visible) return null;
  return (
    <View style={styles.wrap} pointerEvents="none">
      <View style={[styles.box, { backgroundColor: c.onInk }]} accessibilityRole="alert" accessibilityLiveRegion="polite">
        <Text variant="labelLg" color={c.ink}>{text}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { height: 0, marginBottom: -spacing.md, alignItems: 'center', overflow: 'visible', zIndex: 1 },
  box: { position: 'absolute', top: 0, maxWidth: '100%', borderRadius: radius.lg, paddingHorizontal: 18, paddingVertical: 12 },
});
