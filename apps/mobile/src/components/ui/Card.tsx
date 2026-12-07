import { StyleSheet, View, type ViewProps } from 'react-native';
import { colors, radius, spacing } from '../../theme';

export function Card({ style, ...props }: ViewProps) {
  return <View {...props} style={[styles.card, style]} />;
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surfaceLowest,
    borderColor: colors.outlineVariant,
    borderWidth: 1,
    borderRadius: radius.xl,
    padding: spacing.md,
  },
});
