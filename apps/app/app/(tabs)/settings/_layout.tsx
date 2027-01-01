import { Stack } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { useSession } from '@/features/session/AppProvider';
import { SettingsList } from '@/features/settings/SettingsList';
import { useTheme } from '@/theme/theme';
import { useSplitLayout } from '@/ui';

export const unstable_settings = { initialRouteName: 'index' };

export default function SettingsLayout() {
  const { colors } = useTheme();
  const { user } = useSession();
  const split = useSplitLayout();
  const pages = (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg } }}>
      <Stack.Screen name="index" />
      <Stack.Screen name="account" />
      <Stack.Screen name="display" />
      <Stack.Screen name="cooking" />
      <Stack.Screen name="reminders" />
      <Stack.Screen name="ai" />
      <Stack.Screen name="household" />
      <Stack.Screen name="catalog" />
      <Stack.Screen name="connection" />
      <Stack.Screen name="data" />
      <Stack.Screen name="api-keys/index" />
      <Stack.Screen name="api-keys/[id]" />
      <Stack.Screen name="trash" />
      <Stack.Screen name="help" />
      <Stack.Protected guard={user?.isAdmin ?? false}>
        <Stack.Screen name="users" />
        <Stack.Screen name="server/index" />
        <Stack.Screen name="server/[part]" />
        <Stack.Screen name="ai-usage" />
        <Stack.Screen name="report" />
      </Stack.Protected>
    </Stack>
  );
  return (
    <View style={styles.row}>
      {split ? (
        <View style={[styles.list, { borderRightColor: colors.line }]}>
          <SettingsList />
        </View>
      ) : null}
      <View style={styles.page}>{pages}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flex: 1, flexDirection: 'row' },
  list: { width: 380, borderRightWidth: 1 },
  page: { flex: 1 },
});
