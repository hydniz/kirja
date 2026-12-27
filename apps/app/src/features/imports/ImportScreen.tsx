import { router } from 'expo-router';
import { useEffect, useEffectEvent, useState, type Dispatch, type SetStateAction } from 'react';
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
import { linksIn, MAX_LINKS } from './links';
import { addRecipes, type Pages } from './pages';
import { forgetShared, loadShared, type Shared } from './shared';
import { aiErrorKey } from '@/features/ai/error-codes';
import { useApp } from '@/features/session/AppProvider';
import { splitRecipeText } from './draft';
import { useImports, useImportStore, useStartImport } from './ImportWatcher';
import type { ImportKind, PendingImport } from './store';

/** Reads recipes from photos of a book page, a web page or pasted text. */
export function ImportScreen({ initial, shared }: { initial: ImportKind; shared: string | null }) {
  const { t } = useTranslation();
  const features = useServerFeatures();
  const kinds = (['photo', 'url', 'text'] as const).filter(
    (kind) =>
      kind === 'text' ||
      (kind === 'photo' ? features?.aiPhotoImport : (features?.urlImport ?? true)),
  );
  const [kind, setKind] = useState<ImportKind>(initial);
  const { media } = useApp();
  // Kept here, so that switching between the kinds does not lose what was entered.
  const [recipes, setRecipes] = useState<Pages>([]);
  const [links, setLinks] = useState('');
  const [text, setText] = useState('');
  const [notTaken, setNotTaken] = useState(false);

  const take = useEffectEvent(async ({ text: words, photos }: Shared) => {
    const ids: string[] = [];
    for (const photo of photos) ids.push(await media.add(photo, null));
    if (ids.length > 0) {
      setKind('photo');
      setRecipes((now) => addRecipes(now, ids));
    } else if (linksIn(words).length > 0) {
      setKind('url');
      setLinks(linksIn(words).join('\n'));
    } else if (words.trim()) {
      setKind('text');
      setText(words.trim());
    }
  });
  useEffect(() => {
    if (!shared) return;
    loadShared()
      .then((received) => take(received))
      .then(forgetShared)
      .catch((error: unknown) => {
        console.error('Could not take what was shared', error);
        setNotTaken(true);
      });
  }, [shared]);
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
      {notTaken ? (
        <Text color="accent" role="alert">
          {t('import.notTaken')}
        </Text>
      ) : null}
      {shown === 'photo' ? (
        <Spot name="import.photo">
          <PhotoForm recipes={recipes} onChange={setRecipes} />
        </Spot>
      ) : null}
      {shown === 'url' ? <UrlForm text={links} onChange={setLinks} /> : null}
      {shown === 'text' ? (
        <TextForm ai={features?.ai ?? false} text={text} onChange={setText} />
      ) : null}
      <ImportList />
    </Screen>
  );
}

function PhotoForm({
  recipes,
  onChange,
}: {
  recipes: Pages;
  onChange: Dispatch<SetStateAction<Pages>>;
}) {
  const { t } = useTranslation();
  const start = useStartImport();
  return (
    <View style={styles.form}>
      <RecipePages recipes={recipes} onChange={onChange} />
      <View style={styles.start}>
        <Button
          kind="primary"
          label={t('import.readAll', { count: Math.max(1, recipes.length) })}
          disabled={recipes.length === 0}
          onPress={() => {
            // The newest import is on top of the list, so the first recipe goes last.
            for (const pages of [...recipes].reverse()) start('photo', { pages: [...pages] });
            onChange([]);
          }}
        />
      </View>
    </View>
  );
}

function UrlForm({ text, onChange }: TextFormProps) {
  const { t } = useTranslation();
  const start = useStartImport();
  const [wrong, setWrong] = useState(false);
  const links = linksIn(text);
  function submit() {
    if (links.length === 0) return setWrong(true);
    // The newest import is on top of the list, so the first link goes last.
    for (const url of links.slice(0, MAX_LINKS).reverse()) start('url', { url });
    // What did not fit waits for the next round.
    onChange(links.slice(MAX_LINKS).join('\n'));
  }
  return (
    <View style={styles.form}>
      <Input
        label={t('import.address')}
        value={text}
        multiline
        inputMode="url"
        autoCapitalize="none"
        autoCorrect={false}
        error={wrong ? t('import.wrongAddress') : undefined}
        onChangeText={(next) => {
          setWrong(false);
          onChange(next);
        }}
      />
      <Text variant="small" color="inkMuted">
        {t('import.eachLink')}
      </Text>
      <View style={styles.start}>
        <Button
          kind="primary"
          label={t('import.loadAll', { count: Math.min(MAX_LINKS, Math.max(1, links.length)) })}
          disabled={!text.trim()}
          onPress={submit}
        />
      </View>
    </View>
  );
}

interface TextFormProps {
  text: string;
  onChange: (text: string) => void;
}

function TextForm({ ai, text, onChange }: TextFormProps & { ai: boolean }) {
  const { t, i18n } = useTranslation();
  const start = useStartImport();
  const enough = text.trim().length >= 20;
  return (
    <View style={styles.form}>
      <Input
        label={t('import.text')}
        value={text}
        multiline
        minHeight={240}
        maxLength={40000}
        onChangeText={onChange}
      />
      <View style={styles.start}>
        <Button
          kind="primary"
          label={t('import.read')}
          disabled={!enough}
          onPress={() => {
            if (ai) {
              start('text', { text: text.trim() });
              onChange('');
              return;
            }
            // Without AI the text is split here and goes straight to checking.
            const item = start('text', {
              text: text.trim(),
              state: 'ready',
              result: splitRecipeText(text, i18n.language),
            });
            onChange('');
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
              caption={t('common.remove')}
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
