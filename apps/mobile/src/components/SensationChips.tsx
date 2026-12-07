import { SENSATIONS, type Sensation } from '@app/shared';
import { Pressable, StyleSheet, View } from 'react-native';
import { colors, radius, spacing } from '../theme';
import { Text } from './ui';

/** Chips de sensación (selección múltiple; "Sin dolor" es excluyente con las demás). */
export function SensationChips({
  value,
  onChange,
  disabled,
}: {
  value: Sensation[];
  onChange: (v: Sensation[]) => void;
  disabled?: boolean;
}) {
  function toggle(s: Sensation) {
    if (value.includes(s)) return onChange(value.filter((x) => x !== s));
    if (s === 'sin_dolor') return onChange(['sin_dolor']);
    onChange([...value.filter((x) => x !== 'sin_dolor'), s]);
  }
  return (
    <View style={{ gap: spacing.sm }}>
      <Text variant="labelMd">¿Qué sensación predominó?</Text>
      <View style={styles.wrap}>
        {SENSATIONS.map((s) => {
          const on = value.includes(s.value);
          return (
            <Pressable
              key={s.value}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: on, disabled: !!disabled }}
              disabled={disabled}
              onPress={() => toggle(s.value)}
              style={[styles.chip, on && styles.chipOn, disabled && { opacity: 0.5 }]}
            >
              <Text variant="labelMd" color={on ? colors.onPrimary : colors.onSurface}>{s.label}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: radius.full,
    borderWidth: 1,
    borderColor: colors.outlineVariant,
    backgroundColor: colors.surfaceLow,
  },
  chipOn: { backgroundColor: colors.primary, borderColor: colors.primary },
});
