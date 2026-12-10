import { SENSATIONS, type Sensation } from '@app/shared';
import { Pressable, StyleSheet, View } from 'react-native';
import { spacing, TOUCH, useTheme } from '../theme';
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
  const { c } = useTheme();
  function toggle(s: Sensation) {
    if (value.includes(s)) return onChange(value.filter((x) => x !== s));
    if (s === 'sin_dolor') return onChange(['sin_dolor']);
    onChange([...value.filter((x) => x !== 'sin_dolor'), s]);
  }
  return (
    <View style={{ gap: spacing.sm }}>
      <Text variant="labelLg">¿Qué sensación predominó?</Text>
      <View style={styles.wrap}>
        {SENSATIONS.map((s) => {
          const on = value.includes(s.value);
          return (
            <Pressable
              key={s.value}
              accessibilityRole="checkbox"
              accessibilityLabel={s.label}
              accessibilityState={{ checked: on, disabled: !!disabled }}
              disabled={disabled}
              onPress={() => toggle(s.value)}
              style={[
                styles.chip,
                on ? { backgroundColor: c.strong } : { backgroundColor: c.bg, borderWidth: 1.5, borderColor: c.line },
                disabled && { opacity: 0.5 },
              ]}
            >
              <Text variant="labelMd" color={on ? c.onStrong : c.text}>{s.label}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  chip: {
    minHeight: TOUCH,
    paddingHorizontal: 16,
    borderRadius: 999,
    justifyContent: 'center',
  },
});
