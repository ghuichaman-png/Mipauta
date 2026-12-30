import { Pressable, StyleSheet } from 'react-native';
import { TOUCH, useTheme } from '../theme';
import { Text } from './ui';

/** Opción redondeada. `role`: casilla si se pueden elegir varias, radio si es una sola. */
export function Chip({ label, on, onPress, disabled, role }: { label: string; on: boolean; onPress: () => void; disabled?: boolean; role: 'checkbox' | 'radio' }) {
  const { c } = useTheme();
  return (
    <Pressable
      accessibilityRole={role}
      accessibilityLabel={label}
      accessibilityState={{ checked: on, disabled: !!disabled }}
      disabled={disabled}
      onPress={onPress}
      style={[
        styles.chip,
        on ? { backgroundColor: c.strong, borderColor: c.strong } : { backgroundColor: c.bg, borderColor: c.line },
        disabled && { opacity: 0.5 },
      ]}
    >
      <Text variant="labelMd" color={on ? c.onStrong : c.text}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  chip: { minHeight: TOUCH, paddingHorizontal: 16, borderRadius: 999, borderWidth: 1.5, justifyContent: 'center' },
});
