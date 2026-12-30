import { SENSATIONS, type Sensation } from '@app/shared';
import { StyleSheet, View } from 'react-native';
import { spacing } from '../theme';
import { Chip } from './Chip';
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
      <Text variant="labelLg">¿Qué sensación predominó?</Text>
      <View style={styles.wrap}>
        {SENSATIONS.map((s) => {
          const on = value.includes(s.value);
          return <Chip key={s.value} role="checkbox" label={s.label} on={on} onPress={() => toggle(s.value)} disabled={disabled} />;
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
});
