import { Text as RNText, type TextProps } from 'react-native';
import { isDisplay, type as typo, useTheme, type TypeVariant } from '../../theme';

export function Text({
  variant = 'bodyMd',
  color,
  style,
  ...props
}: TextProps & { variant?: TypeVariant; color?: string }) {
  const { c } = useTheme();
  return (
    <RNText
      {...props}
      style={[typo[variant], { color: color ?? c.text }, isDisplay(variant) && { fontVariant: ['tabular-nums'] }, style]}
    />
  );
}
