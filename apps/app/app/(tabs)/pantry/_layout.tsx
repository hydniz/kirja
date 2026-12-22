import { Stack } from 'expo-router';
import { useTheme } from '@/theme/theme';

export const unstable_settings = { initialRouteName: 'index' };

export default function PantryLayout() {
  const { colors } = useTheme();
  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg } }} />
  );
}
