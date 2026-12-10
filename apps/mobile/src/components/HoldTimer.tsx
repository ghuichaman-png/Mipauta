import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { radius, spacing, TOUCH, useTheme } from '../theme';
import { Text } from './ui';

function mmss(s: number): string {
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

/** Temporizador de pausa/mantención (cuenta regresiva desde `seconds`). Pensado para la pantalla de señal. */
export function HoldTimer({ seconds }: { seconds: number }) {
  const { c } = useTheme();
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

  const label = running ? 'Detener' : left === 0 ? 'Reiniciar' : `Iniciar ${seconds} s`;
  return (
    <View style={styles.row}>
      <View>
        <Text variant="labelMd" color={c.onSignal}>Temporizador de pausa</Text>
        <Text variant="displaySm" color={c.onSignal} accessibilityLiveRegion="polite">{mmss(left)}</Text>
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        onPress={toggle}
        style={[styles.btn, { borderColor: c.ink }]}
      >
        <Text variant="labelLg" color={c.onSignal}>{label}</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  btn: {
    minHeight: TOUCH,
    justifyContent: 'center',
    paddingHorizontal: spacing.md,
    borderRadius: radius.md,
    borderWidth: 2,
  },
});
