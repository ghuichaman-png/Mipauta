import { useEffect, useRef } from 'react';
import { Animated, Pressable, StyleSheet, View } from 'react-native';
import { useReduceMotion } from '../lib/useReduceMotion';
import { radius, TOUCH, useTheme } from '../theme';
import { Text } from './ui';

function SetBlock({ n, on, onPress }: { n: number; on: boolean; onPress: () => void }) {
  const { c } = useTheme();
  const reduce = useReduceMotion();
  const scale = useRef(new Animated.Value(1)).current;
  const first = useRef(true);

  // Al marcarse, el bloque crece 4 % durante ~180 ms. Con "reducir movimiento" solo cambia de color.
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    if (!on || reduce) return;
    Animated.sequence([
      Animated.timing(scale, { toValue: 1.04, duration: 90, useNativeDriver: true }),
      Animated.timing(scale, { toValue: 1, duration: 90, useNativeDriver: true }),
    ]).start();
  }, [on, reduce, scale]);

  return (
    <Animated.View style={[styles.cell, { transform: [{ scale }] }]}>
      <Pressable
        accessibilityRole="checkbox"
        accessibilityLabel={`Serie ${n}`}
        accessibilityState={{ checked: on }}
        onPress={onPress}
        style={[styles.block, { borderColor: c.ink, backgroundColor: on ? c.ink : 'transparent' }]}
      >
        <Text variant="labelLg" color={on ? c.onInk : c.ink}>{`Serie ${n}`}</Text>
      </Pressable>
    </Animated.View>
  );
}

/** Bloques "Serie n" de 52 px para marcar el avance dentro del ejercicio (solo en pantalla, sobre fondo señal). */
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
    <View style={styles.row} accessibilityRole="list">
      {Array.from({ length: sets }, (_, i) => {
        const n = i + 1;
        const on = n <= done;
        return <SetBlock key={n} n={n} on={on} onPress={() => onToggle(on && n === done ? n - 1 : n)} />;
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  cell: { flexGrow: 1, flexBasis: '30%' },
  block: {
    height: TOUCH,
    borderRadius: radius.md,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
