import { MaterialIcons } from '@expo/vector-icons';
import { Pressable, StyleSheet, View } from 'react-native';
import { colors, radius, spacing } from '../theme';
import { Text } from './ui';

/** Pastillas "Serie n" para marcar el avance dentro del ejercicio (solo en pantalla). */
export function SeriesCounter({
  sets,
  done,
  onToggle,
}: {
  sets: number;
  done: number;
  onToggle: (n: number) => void;
}) {
  return (
    <View style={{ gap: spacing.sm }}>
      <View style={styles.header}>
        <Text variant="titleMd">Marca tus series</Text>
        <Text variant="monoMd" color={colors.primary}>{`${done} / ${sets} series`}</Text>
      </View>
      <View style={styles.row}>
        {Array.from({ length: sets }, (_, i) => {
          const n = i + 1;
          const on = n <= done;
          return (
            <Pressable
              key={n}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: on }}
              onPress={() => onToggle(on && n === done ? n - 1 : n)}
              style={[styles.pill, on && styles.pillOn]}
            >
              <MaterialIcons
                name={on ? 'check-circle' : 'radio-button-unchecked'}
                size={16}
                color={on ? colors.onSuccessContainer : colors.onSurface}
              />
              <Text variant="labelMd" color={on ? colors.onSuccessContainer : colors.onSurface}>{`Serie ${n}`}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  pill: {
    flexGrow: 1,
    flexBasis: '28%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    minHeight: 44,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.outlineVariant,
    backgroundColor: colors.surfaceLow,
  },
  pillOn: { backgroundColor: colors.successContainer, borderColor: colors.success },
});
