import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { isWeb } from '@/lib/platform';
import { useServerFeatures } from '@/features/ai/features';
import { AddPhotos } from '@/features/photos/PhotoRows';
import { useTheme } from '@/theme/theme';
import { radius, space } from '@/theme/tokens';
import { Button, Text, useWideLayout } from '@/ui';
import { PageRow } from './PageRow';
import { PageViewer, type OpenPage } from './PageViewer';
import { AddPdf } from './AddPdf';
import {
  addFile,
  addRecipes,
  canJoin,
  changePage,
  joinPrevious,
  removePage,
  splitAll,
  splitBefore,
  type Pages,
} from './pages';

interface RecipePagesProps {
  recipes: Pages;
  onChange: (update: (now: Pages) => Pages) => void;
}

/** Photos of one or more recipes. Each photo is a recipe until it is joined to the one before. */
export function RecipePages({ recipes, onChange }: RecipePagesProps) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const wide = useWideLayout();
  const features = useServerFeatures();
  const [open, setOpen] = useState<OpenPage | null>(null);
  const nameOf = (index: number, at: number) =>
    `${t('import.recipe', { number: index + 1 })}, ${t('import.page', { number: at + 1 })}`;
  return (
    <>
      {recipes.map((pages, index) => {
        const title = t('import.recipe', { number: index + 1 });
        return (
          <View
            key={pages[0]!.mediaId}
            role="group"
            aria-label={title}
            style={[styles.recipe, { borderColor: colors.line }]}
          >
            <View style={styles.head}>
              <Text variant="bodyBold">{title}</Text>
              {pages.length > 1 ? (
                <Button
                  label={t('import.splitAll')}
                  aria-label={`${title}, ${t('import.splitAll')}`}
                  onPress={() => onChange((now) => splitAll(now, index))}
                />
              ) : null}
              {index > 0 ? (
                <Button
                  label={t('import.join')}
                  aria-label={`${title}, ${t('import.join')}`}
                  disabled={!canJoin(recipes, index)}
                  onPress={() => onChange((now) => joinPrevious(now, index))}
                />
              ) : null}
            </View>
            {pages.map((page, at) => (
              <View key={page.mediaId} style={styles.page}>
                {at > 0 ? (
                  <View style={[styles.split, { borderColor: colors.line }]}>
                    <Button
                      kind="quiet"
                      label={t('import.split')}
                      onPress={() => onChange((now) => splitBefore(now, page.mediaId))}
                    />
                  </View>
                ) : null}
                <PageRow
                  page={page}
                  name={t('import.page', { number: at + 1 })}
                  fullName={nameOf(index, at)}
                  onChange={(changes) => onChange((now) => changePage(now, page.mediaId, changes))}
                  onOpen={() => setOpen({ mediaId: page.mediaId, mode: 'view' })}
                  onCrop={() => setOpen({ mediaId: page.mediaId, mode: 'crop' })}
                  onRemove={() => onChange((now) => removePage(now, page.mediaId))}
                />
              </View>
            ))}
          </View>
        );
      })}
      <Text variant="small" color="inkMuted">
        {t('import.eachPhoto')}
        {isWeb && wide ? ` ${t('import.dropOrPaste')}` : null}
      </Text>
      <AddPhotos recipeId={null} onAdded={(ids) => onChange((now) => addRecipes(now, ids))} />
      {features?.pdfImport ? (
        <AddPdf onAdded={(ids) => onChange((now) => addFile(now, ids))} />
      ) : null}
      <PageViewer
        pages={recipes.flatMap((pages, index) =>
          pages.map((page, at) => ({ page, name: nameOf(index, at) })),
        )}
        open={open}
        onOpen={setOpen}
        onChange={(mediaId, changes) => onChange((now) => changePage(now, mediaId, changes))}
      />
    </>
  );
}

const styles = StyleSheet.create({
  recipe: { borderWidth: 1, borderRadius: radius.sheet, padding: space.md, gap: space.md },
  head: {
    minHeight: 44,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space.sm,
  },
  page: { gap: space.sm },
  split: { flexDirection: 'row', borderTopWidth: 1, paddingTop: space.sm },
});
