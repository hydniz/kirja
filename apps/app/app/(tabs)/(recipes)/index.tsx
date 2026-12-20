import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { LibraryList } from '@/features/library/LibraryList';
import { Text, useSplitLayout } from '@/ui';

export default function RecipesScreen() {
  const { t } = useTranslation();
  // On wide screens the list stands next to this and all other recipe pages.
  if (!useSplitLayout()) return <LibraryList />;
  return (
    <View style={styles.empty}>
      <Text color="inkMuted">{t('recipes.pick')}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center' },
});
