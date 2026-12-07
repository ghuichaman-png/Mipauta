import {
  FiraCode_500Medium,
  FiraCode_600SemiBold,
} from '@expo-google-fonts/fira-code';
import {
  InstrumentSans_400Regular,
  InstrumentSans_500Medium,
  InstrumentSans_600SemiBold,
} from '@expo-google-fonts/instrument-sans';
import { Manrope_600SemiBold, Manrope_700Bold } from '@expo-google-fonts/manrope';
import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AppStateProvider, useAppState } from '../src/lib/appState';
import { PatientDataProvider } from '../src/lib/patientData';
import { configureNotifications } from '../src/lib/reminders';
import { colors } from '../src/theme';

SplashScreen.preventAutoHideAsync().catch(() => undefined);
configureNotifications();

function Gate() {
  const { phase } = useAppState();
  const [fontsLoaded] = useFonts({
    Manrope_600SemiBold,
    Manrope_700Bold,
    InstrumentSans_400Regular,
    InstrumentSans_500Medium,
    InstrumentSans_600SemiBold,
    FiraCode_500Medium,
    FiraCode_600SemiBold,
  });
  const ready = fontsLoaded && phase !== 'loading';

  useEffect(() => {
    if (ready) SplashScreen.hideAsync().catch(() => undefined);
  }, [ready]);

  if (!ready) return null;

  return (
    <PatientDataProvider enabled={phase === 'ready'}>
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.background } }}>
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
        </Stack.Protected>
      </Stack>
    </PatientDataProvider>
  );
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <AppStateProvider>
        <StatusBar style="dark" />
        <Gate />
      </AppStateProvider>
    </SafeAreaProvider>
  );
}
