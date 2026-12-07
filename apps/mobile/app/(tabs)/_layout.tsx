import { MaterialIcons } from '@expo/vector-icons';
import { Tabs } from 'expo-router';
import { colors, fonts } from '../../src/theme';

type IconName = React.ComponentProps<typeof MaterialIcons>['name'];

function icon(name: IconName) {
  return ({ color, size }: { color: unknown; size: number }) => (
    <MaterialIcons name={name} size={size} color={color as string} />
  );
}

export default function TabsLayout() {
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.onSurfaceVariant,
        tabBarLabelStyle: { fontFamily: fonts.bodySemi, fontSize: 12 },
        tabBarStyle: { backgroundColor: colors.surfaceLowest, borderTopColor: colors.outlineVariant, minHeight: 60 },
      }}
    >
      <Tabs.Screen name="index" options={{ title: 'Hoy', tabBarIcon: icon('today') }} />
      <Tabs.Screen name="progreso" options={{ title: 'Progreso', tabBarIcon: icon('insights') }} />
      <Tabs.Screen name="pauta" options={{ title: 'Pauta', tabBarIcon: icon('assignment') }} />
    </Tabs>
  );
}
