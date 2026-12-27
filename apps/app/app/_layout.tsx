import '@/i18n';
import { AtkinsonHyperlegibleNext_400Regular } from '@expo-google-fonts/atkinson-hyperlegible-next/400Regular';
import { AtkinsonHyperlegibleNext_500Medium } from '@expo-google-fonts/atkinson-hyperlegible-next/500Medium';
import { AtkinsonHyperlegibleNext_700Bold } from '@expo-google-fonts/atkinson-hyperlegible-next/700Bold';
import { Newsreader_400Regular } from '@expo-google-fonts/newsreader/400Regular';
import { Newsreader_500Medium } from '@expo-google-fonts/newsreader/500Medium';
import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import * as SystemUI from 'expo-system-ui';
import { useCallback, useEffect, useState } from 'react';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { CatalogEnricher } from '@/features/ai/CatalogEnricher';
import { ScanWatcher } from '@/features/pantry/scans';
import { ImportWatcher } from '@/features/imports/ImportWatcher';
import { MealWatcher } from '@/features/meal/MealWatcher';
import { AheadWatcher } from '@/features/reminders/AheadWatcher';
import { ExpiryWatcher } from '@/features/reminders/ExpiryWatcher';
import { AppProvider, useSession } from '@/features/session/AppProvider';
import { CrashGuard } from '@/features/session/CrashGuard';
import { SessionBar } from '@/features/session/SessionBar';
import { TimerProvider } from '@/features/timers/TimerProvider';
import { TimerShortcut } from '@/features/timers/TimerShortcut';
import { isWeb } from '@/lib/platform';
import { keepForOffline } from '@/lib/service-worker';
import { ThemeProvider, useTheme } from '@/theme/theme';

void SplashScreen.preventAutoHideAsync();
keepForOffline();

export default function RootLayout() {
  const [loaded, error] = useFonts({
    AtkinsonHyperlegibleNext_400Regular,
    AtkinsonHyperlegibleNext_500Medium,
    AtkinsonHyperlegibleNext_700Bold,
    Newsreader_400Regular,
    Newsreader_500Medium,
  });
  const fontsReady = loaded || error !== null;
  const [opened, setOpened] = useState(false);
  const markOpened = useCallback(() => setOpened(true), []);

  useEffect(() => {
    if (fontsReady && opened) void SplashScreen.hideAsync();
  }, [fontsReady, opened]);

  if (!fontsReady) return null;
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <ThemeProvider>
          <Background />
          <CrashGuard>
            <AppProvider onReady={markOpened}>
              <Navigation />
            </AppProvider>
          </CrashGuard>
        </ThemeProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

/** Status bar and page color, also behind screens that do not fill everything. */
function Background() {
  const { colors, scheme } = useTheme();
  useEffect(() => void SystemUI.setBackgroundColorAsync(colors.bg), [colors.bg]);
  useEffect(() => {
    // Scrollbars and native controls of the browser follow the theme.
    if (isWeb) document.documentElement.style.colorScheme = scheme;
  }, [scheme]);
  return <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />;
}

function Navigation() {
  const { colors } = useTheme();
  const { user, setupDone } = useSession();
  const stack = (
    <SessionBar>
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg } }}>
        <Stack.Protected guard={user !== null && setupDone}>
          <Stack.Screen name="(tabs)" />
          <Stack.Screen name="cook/[id]" />
          <Stack.Screen name="meal/index" />
          <Stack.Screen name="timer" options={{ animation: 'none' }} />
          <Stack.Screen name="sign-in" />
        </Stack.Protected>
        <Stack.Protected guard={user !== null && !setupDone}>
          <Stack.Screen name="setup" />
        </Stack.Protected>
        <Stack.Protected guard={user === null}>
          <Stack.Screen name="welcome" />
        </Stack.Protected>
        <Stack.Screen name="invite/[code]" />
        <Stack.Screen name="password/[code]" />
        <Stack.Screen name="start/[code]" />
      </Stack>
    </SessionBar>
  );
  // Timers ring on every screen once someone is signed in.
  return user !== null && setupDone ? (
    <TimerProvider>
      <ImportWatcher />
      <ScanWatcher />
      <CatalogEnricher />
      <MealWatcher />
      <ExpiryWatcher />
      <AheadWatcher />
      <TimerShortcut />
      {stack}
    </TimerProvider>
  ) : (
    stack
  );
}
