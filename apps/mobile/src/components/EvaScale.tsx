import { Pressable, StyleSheet, View } from 'react-native';
import { fonts, radius, spacing, TOUCH, useTheme } from '../theme';
import { Text } from './ui';

const VALUES = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10];

function rgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
function mix(a: string, b: string, t: number): string {
  const [ar, ag, ab] = rgb(a);
  const [br, bg, bb] = rgb(b);
  const h = (x: number, y: number) => Math.round(x + (y - x) * t).toString(16).padStart(2, '0');
  return `#${h(ar, br)}${h(ag, bg)}${h(ab, bb)}`;
}
function luminance(hex: string): number {
  const [r, g, b] = rgb(hex).map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
function contrast(a: string, b: string): number {
  const x = luminance(a);
  const y = luminance(b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}

/** Verde → amarillo (0–5) → rojo (5–10). */
export function evaColor(v: number, go: string, warn: string, hot: string): string {
  return v <= 5 ? mix(go, warn, v / 5) : mix(warn, hot, (v - 5) / 5);
}

/**
 * Escala EVA 0–10 en una fila con degradado verde→amarillo→rojo; el elegido lleva contorno.
 * `outline` es el color del contorno (tinta sobre fondo señal, texto en las demás pantallas).
 * Con EVA >= 7 avisa que se detenga el ejercicio.
 */
export function EvaScale({
  value,
  onChange,
  disabled,
  outline,
}: {
  value: number | null;
  onChange: (v: number) => void;
  disabled?: boolean;
  outline?: string;
}) {
  const { c } = useTheme();
  const ring = outline ?? c.text;
  return (
    <View style={{ gap: spacing.sm }}>
      <View style={styles.header}>
        <Text variant="labelLg" color={outline ? c.onSignal : c.text}>¿Cuánto dolor sentiste?</Text>
        <Text variant="labelMd" color={outline ? c.onSignal : c.textSoft}>{value === null ? 'Sin elegir' : `EVA ${value}`}</Text>
      </View>
      <View style={styles.row} accessibilityRole="radiogroup">
        {VALUES.map((v) => {
          const on = value === v;
          const bg = evaColor(v, c.go, c.warn, c.hot);
          const fg = contrast(bg, '#FFFFFF') >= contrast(bg, c.ink) ? '#FFFFFF' : c.ink;
          return (
            <Pressable
              key={v}
              accessibilityRole="radio"
              accessibilityState={{ selected: on, disabled: !!disabled }}
              accessibilityLabel={`EVA ${v}`}
              disabled={disabled}
              onPress={() => onChange(v)}
              hitSlop={{ left: 1, right: 1 }}
              style={[styles.hit, disabled && { opacity: 0.5 }]}
            >
              <View style={[styles.ring, on && { borderColor: ring }]}>
                <View style={[styles.cell, { backgroundColor: bg }]}>
                  <Text variant="labelMd" color={fg} style={{ fontFamily: fonts.bodyBold, fontVariant: ['tabular-nums'] }}>
                    {String(v)}
                  </Text>
                </View>
              </View>
            </Pressable>
          );
        })}
      </View>
      {value !== null && value >= 7 ? (
        <View style={[styles.alert, { backgroundColor: c.hotSoft }]} accessibilityRole="alert">
          <Text variant="bodyMd" color={c.onHotSoft}>
            Si el dolor es intenso, detén el ejercicio y avisa a tu tratante
          </Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  row: { flexDirection: 'row', gap: 1 },
  hit: { flex: 1, minHeight: TOUCH },
  ring: { flex: 1, borderRadius: 10, borderWidth: 3, borderColor: 'transparent', padding: 1 },
  cell: { flex: 1, borderRadius: 7, alignItems: 'center', justifyContent: 'center' },
  alert: { borderRadius: radius.md, padding: spacing.sm },
});
