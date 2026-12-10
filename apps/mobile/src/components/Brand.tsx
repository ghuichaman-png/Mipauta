import { Text } from './ui';
import { useTheme } from '../theme';

/** Marca "Mi" + "Pauta" (Pauta en señal). */
export function Brand({ size = 'displayMd' }: { size?: 'displayMd' | 'displayLg' }) {
  const { c } = useTheme();
  return (
    <Text variant={size} accessibilityRole="header" accessibilityLabel="MiPauta">
      Mi<Text variant={size} color={c.signal}>Pauta</Text>
    </Text>
  );
}
