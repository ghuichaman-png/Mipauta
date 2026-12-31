import {
  Archivo_400Regular,
  Archivo_500Medium,
  Archivo_600SemiBold,
  Archivo_800ExtraBold,
} from '@expo-google-fonts/archivo';
import { BigShouldersDisplay_900Black } from '@expo-google-fonts/big-shoulders-display';
import { useFonts } from 'expo-font';
import { NavigationBar } from 'expo-navigation-bar';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useState } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AnimatedSplash } from '../src/components/AnimatedSplash';
import { AppStateProvider, useAppState, type Phase } from '../src/lib/appState';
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

  const [splash, setSplash] = useState(true);

  return (
    <>
      {ready ? <Routes phase={phase} background={c.bg} /> : null}
      {splash ? <AnimatedSplash ready={ready} onDone={() => setSplash(false)} /> : null}
    </>
  );
}

function Routes({ phase, background }: { phase: Phase; background: string }) {
  return (
    <PatientDataProvider enabled={phase === 'ready'}>
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: background } }}>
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
          <Stack.Screen name="activar-pin" />
          <Stack.Screen name="quitar-pin" />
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
        <NavigationBar style={isDark ? 'light' : 'dark'} />
        <Gate />
      </AppStateProvider>
    </SafeAreaProvider>
  );
}
