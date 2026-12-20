import { Tabs } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { NavBar } from '@/features/navigation/NavBar';
import { useTheme } from '@/theme/theme';
import { useWideLayout } from '@/ui';

export default function TabsLayout() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const wide = useWideLayout();
  return (
    <Tabs
      tabBar={({ state, navigateToTab }) => (
        <NavBar
          active={state.routes[state.index]?.name ?? 'index'}
          onSelect={(name) => {
            const route = state.routes.find((candidate) => candidate.name === name);
            if (route) navigateToTab(route.key);
          }}
        />
      )}
      screenOptions={{
        headerShown: false,
        tabBarPosition: wide ? 'left' : 'bottom',
        sceneStyle: { backgroundColor: colors.bg },
      }}
    >
      <Tabs.Screen name="index" options={{ title: t('nav.recipes') }} />
      <Tabs.Screen name="plan" options={{ title: t('nav.plan') }} />
      <Tabs.Screen name="shopping" options={{ title: t('nav.shopping') }} />
      <Tabs.Screen name="pantry" options={{ title: t('nav.pantry') }} />
      <Tabs.Screen name="settings" options={{ title: t('nav.settings') }} />
    </Tabs>
  );
}
