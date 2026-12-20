import { Stack } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { LibraryList } from '@/features/library/LibraryList';
import { LibraryProvider } from '@/features/library/LibraryProvider';
import { useTheme } from '@/theme/theme';
import { useSplitLayout } from '@/ui';

export const unstable_settings = { initialRouteName: 'index' };

export default function RecipesLayout() {
  const { colors } = useTheme();
  const split = useSplitLayout();
  return (
    <LibraryProvider>
      <View style={styles.row}>
        {split ? (
          <View style={[styles.list, { borderRightColor: colors.line }]}>
            <LibraryList />
          </View>
        ) : null}
        <View style={styles.detail}>
          <Stack
            screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg } }}
          />
        </View>
      </View>
    </LibraryProvider>
  );
}

const styles = StyleSheet.create({
  row: { flex: 1, flexDirection: 'row' },
  list: { width: 400, borderRightWidth: 1 },
  detail: { flex: 1 },
});
