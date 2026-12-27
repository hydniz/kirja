import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { useLive } from '@/data/use-live';
import {
  deleteRecipes,
  loadTrash,
  restoreRecipes,
  TRASH_DAYS,
  type DeletedRecipe,
} from '@/features/recipes/store';
import { useApp } from '@/features/session/AppProvider';
import { SettingsPage } from '@/features/settings/SettingsPage';
import { formatDate } from '@/lib/format';
import { useTheme } from '@/theme/theme';
import { space } from '@/theme/tokens';
import { Button, Text, UndoBar, type Undo } from '@/ui';

/** Recipes that were deleted lately, with a way back. */
export default function TrashScreen() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const { db } = useApp();
  const rows = useLive(['trash'], (orm) => loadTrash(orm));
  const [undo, setUndo] = useState<Undo | null>(null);
  const clearUndo = useCallback(() => setUndo(null), []);

  function restore({ id, title }: DeletedRecipe) {
    void restoreRecipes(db, [id]);
    setUndo({
      message: t('recipes.restored', { title }),
      undo: () => void deleteRecipes(db, [id]),
    });
  }

  return (
    <>
      <SettingsPage title={t('trash.title')}>
        <Text color="inkMuted">{t('trash.text', { count: TRASH_DAYS })}</Text>
        {rows?.length === 0 ? <Text>{t('trash.empty')}</Text> : null}
        <View>
          {rows?.map((row) => (
            <View key={row.id} style={[styles.row, { borderBottomColor: colors.rowLine }]}>
              <View style={styles.text}>
                <Text variant="bodyBold">{row.title}</Text>
                <Text variant="small" color="inkMuted">
                  {t('trash.detail', { date: formatDate(row.deletedAt), library: row.library })}
                </Text>
              </View>
              <Button
                label={t('recipes.restore')}
                aria-label={t('trash.restore', { title: row.title })}
                onPress={() => restore(row)}
              />
            </View>
          ))}
        </View>
      </SettingsPage>
      <UndoBar undo={undo} undoLabel={t('common.undo')} onDone={clearUndo} />
    </>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    paddingVertical: space.md,
    borderBottomWidth: 1,
  },
  text: { flex: 1, gap: space.xs },
});
