import type { ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { spacing, useTheme } from '../../theme';

/** Espacio que ocupa la barra de pestañas flotante al final del scroll. */
export const TAB_BAR_SPACE = 104;

/**
 * Contenedor de pantalla. Por defecto una columna con margen y scroll opcional (con "tirar para actualizar").
 * `padded={false}` deja el contenido a todo el ancho (franjas). `tabBar` reserva espacio para la barra flotante.
 * `background` cambia el fondo (p. ej. la pantalla de ejercicio en señal).
 */
export function Screen({
  children,
  scroll = true,
  onRefresh,
  refreshing = false,
  padded = true,
  tabBar = false,
  background,
}: {
  children: ReactNode;
  scroll?: boolean;
  onRefresh?: () => void;
  refreshing?: boolean;
  padded?: boolean;
  tabBar?: boolean;
  background?: string;
}) {
  const { c } = useTheme();
  const content = [
    padded ? styles.padded : styles.flush,
    tabBar && { paddingBottom: TAB_BAR_SPACE + (padded ? spacing.md : 0) },
  ];
  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: background ?? c.bg }]} edges={['top', 'left', 'right']}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        {scroll ? (
          <ScrollView
            contentContainerStyle={content}
            keyboardShouldPersistTaps="handled"
            refreshControl={onRefresh ? <RefreshControl refreshing={refreshing} onRefresh={onRefresh} /> : undefined}
          >
            {children}
          </ScrollView>
        ) : (
          <View style={[{ flex: 1 }, ...content]}>{children}</View>
        )}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  padded: { padding: spacing.pageMargin, gap: spacing.md, flexGrow: 1 },
  flush: { flexGrow: 1 },
});
