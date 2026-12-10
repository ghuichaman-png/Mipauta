import { StyleSheet, View, type ViewProps } from 'react-native';
import { radius, spacing, useTheme } from '../../theme';

export function Card({ style, ...props }: ViewProps) {
  const { c } = useTheme();
  return <View {...props} style={[styles.card, { backgroundColor: c.surface }, style]} />;
}

const styles = StyleSheet.create({
  card: { borderRadius: radius.xxl, padding: spacing.md },
});
