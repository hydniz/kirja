import { router, Tabs, useIsFocused, usePathname } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { PhotoProvider } from '@/features/photos/PhotoProvider';
import { useFirstPage } from '@/features/navigation/first-page';
import { NavBar } from '@/features/navigation/NavBar';
import { TimerDock } from '@/features/timers/TimerDock';
import { useGlobalShortcut } from '@/lib/use-shortcut';
import { useTheme } from '@/theme/theme';
import { useWideLayout } from '@/ui';

export default function TabsLayout() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const wide = useWideLayout();
  const firstPage = useFirstPage();
  // A recipe has its own actions at the bottom, where the thumb is.
  const pathname = usePathname();
  const isWriting = /\/(?:edit|new)$/.test(pathname);
  useGlobalShortcut('n', () => router.push('/recipe/new'), useIsFocused() && !isWriting);
  const hidden = !wide && (pathname.startsWith('/recipe') || pathname.startsWith('/cook'));
  return (
    <PhotoProvider>
      <Tabs
        tabBar={({ state, navigateToTab }) =>
          hidden ? (
            <TimerDock />
          ) : (
            <>
              {wide ? null : <TimerDock />}
              <NavBar
                active={state.routes[state.index]?.name ?? '(recipes)'}
                onSelect={(name) => {
                  const route = state.routes.find((candidate) => candidate.name === name);
                  if (!route) return;
                  const isActive = route.key === state.routes[state.index]?.key;
                  if (isActive || firstPage.isMissing(name)) firstPage.show(name);
                  if (!isActive) navigateToTab(route.key);
                }}
              />
            </>
          )
        }
        screenOptions={{
          headerShown: false,
          tabBarPosition: wide ? 'left' : 'bottom',
          sceneStyle: { backgroundColor: colors.bg },
        }}
      >
        <Tabs.Screen name="(recipes)" options={{ title: t('nav.recipes') }} />
        <Tabs.Screen name="plan" options={{ title: t('nav.plan') }} />
        <Tabs.Screen name="shopping" options={{ title: t('nav.shopping') }} />
        <Tabs.Screen name="pantry" options={{ title: t('nav.pantry') }} />
        <Tabs.Screen name="settings" options={{ title: t('nav.settings') }} />
        <Tabs.Screen name="today" options={{ title: t('nav.today') }} />
      </Tabs>
    </PhotoProvider>
  );
}
