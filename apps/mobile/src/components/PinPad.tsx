import { Pressable, StyleSheet, View } from 'react-native';
import { radius, useTheme } from '../theme';
import { Text } from './ui';

export const PIN_MAX = 6;

/** Puntos del PIN: los llenos en señal. */
export function PinDots({ length }: { length: number }) {
  const { c } = useTheme();
  return (
    <View style={styles.dots} accessible accessibilityLabel={`${length} de ${PIN_MAX} dígitos`}>
      {Array.from({ length: PIN_MAX }, (_, i) => (
        <View
          key={i}
          style={[
            styles.dot,
            i < length ? { backgroundColor: c.signal, borderColor: c.signal } : { borderColor: c.line },
          ]}
        />
      ))}
    </View>
  );
}

/**
 * Teclado de 3×3 + 0 (teclas de 62 px, radio 18). Abajo a la izquierda va una acción opcional
 * (p. ej. "Olvidé mi PIN") y a la derecha "Borrar".
 */
export function PinPad({
  value,
  onChange,
  disabled,
  action,
}: {
  value: string;
  onChange: (v: string) => void;
  disabled?: boolean;
  action?: { label: string; onPress: () => void };
}) {
  const { c } = useTheme();
  const add = (d: string) => value.length < PIN_MAX && onChange(value + d);
  const digit = (d: string) => (
    <Pressable
      key={d}
      accessibilityRole="button"
      accessibilityLabel={`Dígito ${d}`}
      disabled={disabled}
      onPress={() => add(d)}
      style={({ pressed }) => [styles.key, { backgroundColor: c.surface, opacity: disabled ? 0.5 : pressed ? 0.7 : 1 }]}
    >
      <Text variant="displaySm" style={{ fontSize: 36, lineHeight: 38 }}>{d}</Text>
    </Pressable>
  );
  return (
    <View style={styles.grid}>
      {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map(digit)}
      {action ? (
        <Pressable accessibilityRole="button" accessibilityLabel={action.label} onPress={action.onPress} style={styles.key}>
          <Text variant="labelMd" color={c.textSoft} style={{ textAlign: 'center' }}>{action.label}</Text>
        </Pressable>
      ) : (
        <View style={styles.key} />
      )}
      {digit('0')}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Borrar"
        disabled={disabled || value.length === 0}
        onPress={() => onChange(value.slice(0, -1))}
        style={styles.key}
      >
        <Text variant="labelMd" color={c.textSoft}>Borrar</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  dots: { flexDirection: 'row', gap: 14, justifyContent: 'center' },
  dot: { width: 18, height: 18, borderRadius: 9, borderWidth: 2.5 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  key: {
    width: '31.5%',
    flexGrow: 1,
    height: 62,
    borderRadius: radius.xl,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
