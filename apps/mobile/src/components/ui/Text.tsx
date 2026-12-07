import { Text as RNText, type TextProps } from 'react-native';
import { colors, type as typo } from '../../theme';

type Variant = keyof typeof typo;

export function Text({
  variant = 'bodyMd',
  color = colors.onSurface,
  style,
  ...props
}: TextProps & { variant?: Variant; color?: string }) {
  const mono = variant === 'monoLg' || variant === 'monoMd';
  return (
    <RNText
      {...props}
      style={[typo[variant], { color }, mono && { fontVariant: ['tabular-nums'] }, style]}
    />
  );
}
