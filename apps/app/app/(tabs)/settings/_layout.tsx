import { Stack } from 'expo-router';
import { useSession } from '@/features/session/AppProvider';
import { useTheme } from '@/theme/theme';

export const unstable_settings = { initialRouteName: 'index' };

export default function SettingsLayout() {
  const { colors } = useTheme();
  const { user } = useSession();
  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg } }}>
      <Stack.Screen name="index" />
      <Stack.Screen name="account" />
      <Stack.Screen name="household" />
      <Stack.Screen name="catalog" />
      <Stack.Screen name="help" />
      <Stack.Protected guard={user?.isAdmin ?? false}>
        <Stack.Screen name="users" />
        <Stack.Screen name="ai-usage" />
        <Stack.Screen name="report" />
      </Stack.Protected>
    </Stack>
  );
}
