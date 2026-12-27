import { Redirect } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { LibraryList } from '@/features/library/LibraryList';
import { useStartsToday } from '@/features/today/start';
import { Text, useSplitLayout } from '@/ui';

export default function RecipesScreen() {
  const { t } = useTranslation();
  const split = useSplitLayout();
  if (useStartsToday()) return <Redirect href="/today" />;
  // On wide screens the list stands next to this and all other recipe pages.
  if (!split) return <LibraryList />;
  return (
    <View style={styles.empty}>
      <Text color="inkMuted">{t('recipes.pick')}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center' },
});
