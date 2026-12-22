import { router } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Linking, ScrollView, StyleSheet, View } from 'react-native';
import { useLibrary } from '@/features/library/LibraryProvider';
import { isWritable } from '@/features/library/use-libraries';
import { Pager } from '@/features/photos/Pager';
import { Photo } from '@/features/photos/Photo';
import { RecipeEditor } from '@/features/recipes/editor/RecipeEditor';
import { createRecipe } from '@/features/recipes/store';
import { useAuthor } from '@/features/recipes/use-recipe';
import { useApp } from '@/features/session/AppProvider';
import { useSettings } from '@/features/settings/use-settings';
import { platform } from '@/lib/platform';
import { useTheme } from '@/theme/theme';
import { radius, space } from '@/theme/tokens';
import { BackButton, Screen, Text } from '@/ui';
import { fromImport, uncertainOf } from './draft';
import { useImportStore } from './ImportWatcher';
import type { PendingImport } from './store';

const origins = {
  photo: 'imported_photo',
  url: 'imported_url',
  text: 'imported_text',
  leftovers: 'ai',
} as const;
const tasks = {
  photo: 'import_photo',
  url: 'import_url',
  text: 'import_text',
  leftovers: 'leftover_recipe',
} as const;

/** The draft of an import in the editor, next to what it was read from. */
export function ImportReview({ id }: { id: string }) {
  const { t } = useTranslation();
  const store = useImportStore();
  const [item] = useState(() => store.get(id));
  if (!item?.result) {
    return (
      <Screen title={t('import.title')} before={<BackButton />}>
        <Text color="inkMuted">{t('import.gone')}</Text>
      </Screen>
    );
  }
  return <Review item={item} result={item.result} />;
}

function Review({
  item,
  result,
}: {
  item: PendingImport;
  result: NonNullable<PendingImport['result']>;
}) {
  const { t } = useTranslation();
  const { db, sync } = useApp();
  const store = useImportStore();
  const author = useAuthor();
  const settings = useSettings();
  const { library, libraries } = useLibrary();
  const [draft] = useState(() => fromImport(result, platform.newId));
  const [uncertain] = useState(() => uncertainOf(result));
  const [place] = useState(() => {
    const writable = libraries.filter(isWritable);
    const target =
      library && isWritable(library)
        ? library
        : (writable.find(({ id }) => id === settings?.defaultLibraryId) ?? writable[0]);
    return {
      libraryId: target?.id ?? '',
      tags: [],
      sourceName: result.attribution.trim().slice(0, 120) || null,
      categoryIds: [],
      photoIds: [],
    };
  });
  const url = result.url ?? (item.kind === 'url' ? item.url : null);
  return (
    <RecipeEditor
      isNew
      heading={t('import.checkTitle')}
      initial={draft}
      place={place}
      review={{
        uncertain,
        categoryKeys: result.categories ?? [],
        source: <Source item={item} url={url} />,
      }}
      libraryName={(id) => libraries.find((entry) => entry.id === id)?.name ?? ''}
      onSave={async (content, { libraryId, tags, sourceName, categoryIds, photoIds }, leave) => {
        const { recipeId } = await createRecipe(db, author, {
          libraryId,
          content,
          tags,
          sourceName,
          categoryIds,
          photoIds,
          origin: origins[item.kind],
          source: {
            kind: item.kind === 'leftovers' ? 'ai_leftovers' : item.kind,
            url,
            mediaIds: item.pages.map((page) => page.mediaId),
            attribution: sourceName,
          },
          ai: item.model ? { model: item.model, task: tasks[item.kind] } : null,
        });
        store.remove(item.id);
        void sync.run();
        leave(() => router.replace(`/recipe/${recipeId}`));
      }}
    />
  );
}

function Source({ item, url }: { item: PendingImport; url: string | null }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  if (item.kind === 'photo') {
    return (
      <Pager
        count={item.pages.length}
        style={styles.pages}
        renderPage={(index, width) => {
          const page = item.pages[index]!;
          return (
            <View style={{ width, height: '100%' }}>
              <Photo
                mediaId={page.mediaId}
                size="1920"
                title=""
                fit="contain"
                label={t('import.page', { number: index + 1 })}
                style={[
                  StyleSheet.absoluteFill,
                  { transform: [{ rotate: `${page.turns * 90}deg` }] },
                ]}
              />
            </View>
          );
        }}
      />
    );
  }
  if (item.kind === 'url' && url) {
    return (
      <View style={[styles.box, { borderColor: colors.line }]}>
        <Text
          role="link"
          color="accent"
          numberOfLines={2}
          onPress={() => void Linking.openURL(url)}
        >
          {url}
        </Text>
      </View>
    );
  }
  return (
    <ScrollView style={[styles.box, styles.text, { borderColor: colors.line }]}>
      <Text selectable>{item.text}</Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  pages: { height: 420, minHeight: 320, flexGrow: 1 },
  box: { borderWidth: 1, borderRadius: radius.control, padding: space.md },
  text: { maxHeight: 420 },
});
