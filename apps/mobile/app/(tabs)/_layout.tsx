import { Tabs } from 'expo-router';
import type { ComponentProps } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from '../../src/components/ui';
import { UpdateBanner } from '../../src/components/UpdateBanner';
import { fonts, TOUCH, useTheme } from '../../src/theme';

type BottomTabBarProps = Parameters<NonNullable<ComponentProps<typeof Tabs>['tabBar']>>[0];

/** Barra de pestañas flotante y redondeada; la activa lleva un indicador de 4 px en señal. */
function FloatingTabBar({ state, descriptors, emitter, navigateToTab, insets }: BottomTabBarProps) {
  const { c, isDark } = useTheme();
  return (
    <View
      style={[
        styles.bar,
        { bottom: 10 + insets.bottom, backgroundColor: isDark ? c.surface : '#FFFFFF' },
        isDark ? null : { borderWidth: 1.5, borderColor: c.line },
      ]}
    >
      {state.routes.map((route, i) => {
        const focused = state.index === i;
        const title = descriptors[route.key]?.options.title ?? route.name;
        return (
          <Pressable
            key={route.key}
            accessibilityRole="tab"
            accessibilityLabel={title}
            accessibilityState={{ selected: focused }}
            onPress={() => {
              const e = emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
              if (!focused && !e.defaultPrevented) navigateToTab(route.key);
            }}
            style={styles.tab}
          >
            <View style={[styles.indicator, { backgroundColor: focused ? c.signal : 'transparent' }]} />
            <Text variant="labelSm" color={focused ? c.text : c.textSoft} style={focused ? { fontFamily: fonts.bodyBold } : null}>
              {title}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export default function TabsLayout() {
  return (
    <View style={{ flex: 1 }}>
      <Tabs screenOptions={{ headerShown: false }} tabBar={(props) => <FloatingTabBar {...props} />}>
        <Tabs.Screen name="index" options={{ title: 'Mi rutina' }} />
        <Tabs.Screen name="pauta" options={{ title: 'Mi pauta' }} />
        <Tabs.Screen name="progreso" options={{ title: 'Mi progreso' }} />
      </Tabs>
      <UpdateBanner />
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    position: 'absolute',
    left: 10,
    right: 10,
    flexDirection: 'row',
    justifyContent: 'space-around',
    paddingHorizontal: 6,
    borderRadius: 20,
    elevation: 8,
    shadowColor: '#000',
    shadowOpacity: 0.2,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 6 },
  },
  tab: { flex: 1, minHeight: TOUCH + 8, alignItems: 'center', justifyContent: 'center', gap: 5 },
  indicator: { width: 24, height: 4, borderRadius: 2 },
});
