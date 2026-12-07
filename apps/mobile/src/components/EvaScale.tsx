import { Pressable, StyleSheet, View } from 'react-native';
import { colors, radius, spacing } from '../theme';
import { Text } from './ui';

const VALUES = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10];

/** Escala EVA 0–10. Con EVA >= 7 avisa que se detenga el ejercicio. */
export function EvaScale({
  value,
  onChange,
  disabled,
}: {
  value: number | null;
  onChange: (v: number) => void;
  disabled?: boolean;
}) {
  return (
    <View style={{ gap: spacing.sm }}>
      <View style={styles.header}>
        <Text variant="labelLg">Nivel de dolor (EVA 0–10)</Text>
        <Text variant="monoMd" color={colors.primary}>{value === null ? 'Sin elegir' : `EVA ${value}`}</Text>
      </View>
      <View style={styles.grid} accessibilityRole="radiogroup">
        {VALUES.map((v) => {
          const on = value === v;
          return (
            <Pressable
              key={v}
              accessibilityRole="radio"
              accessibilityState={{ selected: on, disabled: !!disabled }}
              accessibilityLabel={`EVA ${v}`}
              disabled={disabled}
              onPress={() => onChange(v)}
              style={[styles.cell, on && styles.cellOn, disabled && { opacity: 0.5 }]}
            >
              <Text variant="monoMd" color={on ? colors.onPrimary : colors.onSurface}>{String(v)}</Text>
            </Pressable>
          );
        })}
      </View>
      {value !== null && value >= 7 ? (
        <View style={styles.alert} accessibilityRole="alert">
          <Text variant="bodyMd" color={colors.onErrorContainer}>
            Si el dolor es intenso, detén el ejercicio y avisa a tu tratante
          </Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
  cell: {
    width: '15.2%',
    minHeight: 44,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.outlineVariant,
    backgroundColor: colors.surfaceLow,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cellOn: { backgroundColor: colors.primary, borderColor: colors.primary, borderWidth: 2 },
  alert: { backgroundColor: colors.errorContainer, borderRadius: radius.md, padding: spacing.sm },
});
