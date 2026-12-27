import {
  Archivo_400Regular,
  Archivo_500Medium,
  Archivo_600SemiBold,
  Archivo_800ExtraBold,
} from '@expo-google-fonts/archivo';
import { BigShouldersDisplay_900Black } from '@expo-google-fonts/big-shoulders-display';
import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AppStateProvider, useAppState } from '../src/lib/appState';
import { PatientDataProvider } from '../src/lib/patientData';
import { configureNotifications } from '../src/lib/reminders';
import { useTheme } from '../src/theme';

SplashScreen.preventAutoHideAsync().catch(() => undefined);
configureNotifications();

function Gate() {
  const { phase } = useAppState();
  const { c } = useTheme();
  const [fontsLoaded] = useFonts({
    BigShouldersDisplay_900Black,
    Archivo_400Regular,
    Archivo_500Medium,
    Archivo_600SemiBold,
    Archivo_800ExtraBold,
  });
  const ready = fontsLoaded && phase !== 'loading';

  useEffect(() => {
    if (ready) SplashScreen.hideAsync().catch(() => undefined);
  }, [ready]);

  if (!ready) return null;

  return (
    <PatientDataProvider enabled={phase === 'ready'}>
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: c.bg } }}>
        <Stack.Protected guard={phase === 'unlinked'}>
          <Stack.Screen name="vincular" />
        </Stack.Protected>
        <Stack.Protected guard={phase === 'needPin'}>
          <Stack.Screen name="crear-pin" />
        </Stack.Protected>
        <Stack.Protected guard={phase === 'locked'}>
          <Stack.Screen name="desbloquear" />
        </Stack.Protected>
        <Stack.Protected guard={phase === 'ready'}>
          <Stack.Screen name="(tabs)" />
          <Stack.Screen name="ejercicio/[itemId]" />
          <Stack.Screen name="tecnica/[itemId]" />
        </Stack.Protected>
      </Stack>
    </PatientDataProvider>
  );
}

export default function RootLayout() {
  const { isDark } = useTheme();
  return (
    <SafeAreaProvider>
      <AppStateProvider>
        <StatusBar style={isDark ? 'light' : 'dark'} />
        <Gate />
      </AppStateProvider>
    </SafeAreaProvider>
  );
}
