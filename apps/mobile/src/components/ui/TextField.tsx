import { useState } from 'react';
import { StyleSheet, TextInput, View, type TextInputProps } from 'react-native';
import { fonts, radius, spacing, TOUCH, useTheme } from '../../theme';
import { Text } from './Text';

export function TextField({ label, style, onFocus, onBlur, ...props }: TextInputProps & { label?: string }) {
  const { c } = useTheme();
  const [focused, setFocused] = useState(false);
  return (
    <View style={{ gap: 6 }}>
      {label ? <Text variant="labelMd">{label}</Text> : null}
      <TextInput
        accessibilityLabel={label}
        placeholderTextColor={c.textSoft}
        {...props}
        onFocus={(e) => {
          setFocused(true);
          onFocus?.(e);
        }}
        onBlur={(e) => {
          setFocused(false);
          onBlur?.(e);
        }}
        style={[
          styles.input,
          { backgroundColor: focused ? c.bg : c.surface, color: c.text },
          focused ? { borderWidth: 2.5, borderColor: c.text } : { borderWidth: 1.5, borderColor: c.line },
          style,
        ]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  input: {
    minHeight: TOUCH,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    fontFamily: fonts.body,
    fontSize: 16,
  },
});
