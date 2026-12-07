import { MaterialIcons } from '@expo/vector-icons';
import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { colors, radius, spacing } from '../theme';
import { Text } from './ui';

function mmss(s: number): string {
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

/** Temporizador de pausa/mantención (cuenta regresiva desde `seconds`). */
export function HoldTimer({ seconds }: { seconds: number }) {
  const [left, setLeft] = useState(seconds);
  const [running, setRunning] = useState(false);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    if (!running) return;
    timer.current = setInterval(() => {
      setLeft((l) => {
        if (l <= 1) {
          setRunning(false);
          return 0;
        }
        return l - 1;
      });
    }, 1000);
    return () => {
      if (timer.current) clearInterval(timer.current);
    };
  }, [running]);

  function toggle() {
    if (running) return setRunning(false);
    if (left === 0) setLeft(seconds);
    setRunning(true);
  }

  return (
    <View style={styles.row}>
      <View>
        <Text variant="labelMd">Temporizador de pausa</Text>
        <Text variant="monoLg" accessibilityLiveRegion="polite">{mmss(left)}</Text>
      </View>
      <Pressable accessibilityRole="button" onPress={toggle} style={styles.btn}>
        <MaterialIcons name="timer" size={18} color={colors.primary} />
        <Text variant="labelLg" color={colors.primary}>{running ? 'Detener' : left === 0 ? 'Reiniciar' : `Iniciar ${seconds}s`}</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderTopWidth: 1,
    borderTopColor: colors.outlineVariant,
    paddingTop: spacing.md,
  },
  btn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    minHeight: 44,
    paddingHorizontal: spacing.md,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.outlineVariant,
  },
});
