import { ActivityIndicator, Pressable, StyleSheet, type ViewStyle } from 'react-native';
import { radius, spacing, TOUCH, useTheme } from '../../theme';
import { Text } from './Text';

/** primary = señal (texto tinta); dark = tinta/blanco (sobre pantallas de señal); danger = rojo suave. */
type Kind = 'primary' | 'dark' | 'secondary' | 'ghost' | 'danger';

export function Button({
  label,
  onPress,
  kind = 'primary',
  disabled,
  loading,
  style,
}: {
  label: string;
  onPress: () => void;
  kind?: Kind;
  disabled?: boolean;
  loading?: boolean;
  style?: ViewStyle;
}) {
  const { c } = useTheme();
  const off = disabled || loading;
  const bg =
    kind === 'primary' ? c.signal : kind === 'dark' ? c.ink : kind === 'danger' ? c.hotSoft : 'transparent';
  const fg =
    kind === 'primary' ? c.onSignal : kind === 'dark' ? c.onInk : kind === 'danger' ? c.hot : c.text;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!off, busy: !!loading }}
      disabled={off}
      onPress={onPress}
      style={({ pressed }) => [
        styles.base,
        { backgroundColor: bg, opacity: off ? 0.5 : pressed ? 0.85 : 1 },
        kind === 'secondary' && { borderWidth: 2, borderColor: c.text },
        style,
      ]}
    >
      {loading ? <ActivityIndicator color={fg} /> : <Text variant="labelLg" color={fg}>{label}</Text>}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    minHeight: TOUCH,
    borderRadius: radius.lg,
    paddingHorizontal: spacing.lg,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
