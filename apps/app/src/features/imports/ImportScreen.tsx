import { router } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';
import { useServerFeatures } from '@/features/ai/features';
import { useTheme } from '@/theme/theme';
import { space } from '@/theme/tokens';
import {
  BackButton,
  Button,
  Icon,
  IconButton,
  Input,
  Screen,
  Section,
  Spinner,
  Spot,
  Tabs,
  Text,
  type IconName,
} from '@/ui';
import { PageThumb } from './PageRow';
import { RecipePages } from './RecipePages';
import type { Pages } from './pages';
import { aiErrorKey } from '@/features/ai/error-codes';
import { useApp } from '@/features/session/AppProvider';
import { splitRecipeText } from './draft';
import { useImports, useImportStore, useStartImport } from './ImportWatcher';
import type { ImportKind, PendingImport } from './store';

/** Reads recipes from photos of a book page, a web page or pasted text. */
export function ImportScreen({ initial }: { initial: ImportKind }) {
  const { t } = useTranslation();
  const features = useServerFeatures();
  const kinds = (['photo', 'url', 'text'] as const).filter(
    (kind) =>
      kind === 'text' ||
      (kind === 'photo' ? features?.aiPhotoImport : (features?.urlImport ?? true)),
  );
  const [kind, setKind] = useState<ImportKind>(initial);
  const shown = kinds.includes(kind as never) ? kind : 'text';
  return (
    <Screen title={t('import.title')} before={<BackButton />}>
      <Spot name="import.kinds">
        <Tabs
          label={t('import.title')}
          value={shown}
          options={kinds.map((value) => ({ value, label: t(`import.kinds.${value}`) }))}
          onChange={setKind}
        />
      </Spot>
      {shown === 'photo' ? (
        <Spot name="import.photo">
          <PhotoForm />
        </Spot>
      ) : null}
      {shown === 'url' ? <UrlForm /> : null}
      {shown === 'text' ? <TextForm ai={features?.ai ?? false} /> : null}
      <ImportList />
    </Screen>
  );
}

function PhotoForm() {
  const { t } = useTranslation();
  const start = useStartImport();
  const [recipes, setRecipes] = useState<Pages>([]);
  return (
    <View style={styles.form}>
      <RecipePages recipes={recipes} onChange={setRecipes} />
      <View style={styles.start}>
        <Button
          kind="primary"
          label={t('import.readAll', { count: Math.max(1, recipes.length) })}
          disabled={recipes.length === 0}
          onPress={() => {
            // The newest import is on top of the list, so the first recipe goes last.
            for (const pages of [...recipes].reverse()) start('photo', { pages: [...pages] });
            setRecipes([]);
          }}
        />
      </View>
    </View>
  );
}

function UrlForm() {
  const { t } = useTranslation();
  const start = useStartImport();
  const [url, setUrl] = useState('');
  const [wrong, setWrong] = useState(false);
  function submit() {
    const address = /^https?:\/\//i.test(url.trim()) ? url.trim() : `https://${url.trim()}`;
    try {
      const parsed = new URL(address);
      if (!parsed.hostname.includes('.')) throw new Error('no host');
    } catch {
      return setWrong(true);
    }
    start('url', { url: address });
    setUrl('');
  }
  return (
    <View style={styles.form}>
      <Input
        label={t('import.address')}
        value={url}
        inputMode="url"
        autoCapitalize="none"
        autoCorrect={false}
        error={wrong ? t('import.wrongAddress') : undefined}
        onChangeText={(text) => {
          setWrong(false);
          setUrl(text);
        }}
        onSubmitEditing={submit}
      />
      <View style={styles.start}>
        <Button kind="primary" label={t('import.load')} disabled={!url.trim()} onPress={submit} />
      </View>
    </View>
  );
}

function TextForm({ ai }: { ai: boolean }) {
  const { t, i18n } = useTranslation();
  const start = useStartImport();
  const [text, setText] = useState('');
  const enough = text.trim().length >= 20;
  return (
    <View style={styles.form}>
      <Input
        label={t('import.text')}
        value={text}
        multiline
        minHeight={240}
        maxLength={40000}
        onChangeText={setText}
      />
      <View style={styles.start}>
        <Button
          kind="primary"
          label={t('import.read')}
          disabled={!enough}
          onPress={() => {
            if (ai) {
              start('text', { text: text.trim() });
              setText('');
              return;
            }
            // Without AI the text is split here and goes straight to checking.
            const item = start('text', {
              text: text.trim(),
              state: 'ready',
              result: splitRecipeText(text, i18n.language),
            });
            setText('');
            router.push(`/recipe/import/${item.id}`);
          }}
        />
      </View>
    </View>
  );
}

const kindIcons: Record<ImportKind, IconName> = {
  photo: 'camera',
  url: 'link',
  text: 'document',
  leftovers: 'pantry',
};

function ImportList() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const { media } = useApp();
  const items = useImports();
  const store = useImportStore();
  if (items.length === 0) return null;

  function stateText(item: PendingImport) {
    if (item.state === 'failed') return t(aiErrorKey(item.error));
    if (item.state === 'reading' && item.kind === 'leftovers') return t('ai.writing');
    if (item.state === 'waiting' && item.kind === 'photo' && !item.isQueued) {
      return t('import.uploading');
    }
    return t(`import.states.${item.state}`);
  }

  function name(item: PendingImport) {
    if (item.result?.title) return item.result.title;
    if (item.kind === 'photo') return t('import.pages', { count: item.pages.length });
    if (item.kind === 'leftovers') return t('import.kinds.leftovers');
    if (item.kind === 'url') {
      try {
        return new URL(item.url).hostname;
      } catch {
        return item.url;
      }
    }
    return item.text.split('\n')[0]?.slice(0, 60) ?? '';
  }

  return (
    <Section title={t('import.list')}>
      {items.map((item) => {
        const ready = item.state === 'ready';
        const row = (
          <>
            {item.pages[0] ? (
              <PageThumb page={item.pages[0]} size={44} />
            ) : (
              <Icon name={kindIcons[item.kind]} color="inkMuted" />
            )}
            <View style={styles.grow}>
              <Text variant="bodyBold" numberOfLines={1}>
                {name(item)}
              </Text>
              <Text
                variant="small"
                color={item.state === 'failed' ? 'accent' : ready ? 'positive' : 'inkMuted'}
              >
                {stateText(item)}
              </Text>
            </View>
          </>
        );
        return (
          <View key={item.id} style={[styles.item, { borderColor: colors.line }]}>
            {ready ? (
              <Pressable
                role="link"
                onPress={() => router.push(`/recipe/import/${item.id}`)}
                style={styles.itemMain}
              >
                {row}
              </Pressable>
            ) : (
              <View style={styles.itemMain}>{row}</View>
            )}
            {item.state === 'waiting' || item.state === 'reading' ? <Spinner /> : null}
            {ready ? (
              <Button
                kind="strong"
                label={t('import.check')}
                onPress={() => router.push(`/recipe/import/${item.id}`)}
              />
            ) : null}
            {item.state === 'failed' && item.error !== 'no_recipe_found' ? (
              <Button
                label={t('common.retry')}
                onPress={() =>
                  void media
                    .retry(item.kind === 'photo' ? item.pages.map((page) => page.mediaId) : [])
                    .then(() =>
                      store.update(item.id, { state: 'waiting', error: null, jobId: null }),
                    )
                }
              />
            ) : null}
            <IconButton
              kind="quiet"
              icon="trash"
              label={`${t('common.remove')} ${name(item)}`}
              onPress={() => store.remove(item.id)}
            />
          </View>
        );
      })}
    </Section>
  );
}

const styles = StyleSheet.create({
  form: { gap: space.md },
  grow: { flex: 1 },
  start: { flexDirection: 'row', justifyContent: 'flex-end' },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    borderBottomWidth: 1,
    paddingVertical: space.sm,
  },
  itemMain: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: space.md },
});
