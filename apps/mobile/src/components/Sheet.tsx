import type { ReactNode } from 'react';
import { KeyboardAvoidingView, Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useReduceMotion } from '../lib/useReduceMotion';
import { spacing, useTheme } from '../theme';

/** Hoja que sube desde abajo sobre la pantalla actual. El botón Atrás de Android y tocar fuera llaman a `onClose`. */
export function Sheet({ visible, onClose, children }: { visible: boolean; onClose: () => void; children: ReactNode }) {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const reduce = useReduceMotion();
  return (
    <Modal visible={visible} transparent statusBarTranslucent navigationBarTranslucent animationType={reduce ? 'none' : 'slide'} onRequestClose={onClose}>
      <KeyboardAvoidingView behavior="padding" style={styles.root}>
        <Pressable accessibilityRole="button" accessibilityLabel="Cerrar" onPress={onClose} style={styles.backdrop} />
        <View accessibilityViewIsModal style={[styles.sheet, { backgroundColor: c.bg, marginTop: insets.top + spacing.lg }]}>
          <View style={[styles.grab, { backgroundColor: c.line }]} />
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={[styles.content, { paddingBottom: spacing.pageMargin + insets.bottom }]}>
            {children}
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, justifyContent: 'flex-end' },
  backdrop: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(19,27,52,0.65)' },
  sheet: { flexShrink: 1, borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingTop: 12 },
  grab: { width: 40, height: 4, borderRadius: 2, alignSelf: 'center' },
  content: { padding: spacing.pageMargin, gap: spacing.md },
});
