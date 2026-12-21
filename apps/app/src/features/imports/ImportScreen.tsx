import { router } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';
import { useServerFeatures } from '@/features/ai/features';
import { AddPhotos } from '@/features/photos/PhotoRows';
import { Photo } from '@/features/photos/Photo';
import { useApp } from '@/features/session/AppProvider';
import { platform } from '@/lib/platform';
import { useTheme } from '@/theme/theme';
import { radius, space } from '@/theme/tokens';
import {
  BackButton,
  Button,
  Icon,
  IconButton,
  Input,
  Screen,
  Section,
  Tabs,
  Text,
  type IconName,
} from '@/ui';
import { CropSheet } from './CropSheet';
import { splitRecipeText } from './draft';
import { useImports, useImportStore } from './ImportWatcher';
import type { ImportKind, Page, PendingImport } from './store';

const MAX_PAGES = 8;

/** Reads a recipe from photos of a book page, a web page or pasted text. */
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
      <Tabs
        label={t('import.title')}
        value={shown}
        options={kinds.map((value) => ({ value, label: t(`import.kinds.${value}`) }))}
        onChange={setKind}
      />
      {shown === 'photo' ? <PhotoForm /> : null}
      {shown === 'url' ? <UrlForm /> : null}
      {shown === 'text' ? <TextForm ai={features?.ai ?? false} /> : null}
      <ImportList />
    </Screen>
  );
}

function useStart() {
  const { i18n } = useTranslation();
  const { sync } = useApp();
  const store = useImportStore();
  return (kind: ImportKind, fields: Partial<PendingImport>) => {
    const item: PendingImport = {
      id: platform.newId(),
      kind,
      createdAt: Date.now(),
      language: i18n.language,
      pages: [],
      url: '',
      text: '',
      jobId: null,
      state: 'waiting',
      error: null,
      result: null,
      model: null,
      ...fields,
    };
    store.add(item);
    // Photos and their rows go to the server with the next sync.
    if (kind === 'photo') void sync.run();
    return item;
  };
}

function PhotoForm() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const start = useStart();
  const [pages, setPages] = useState<Page[]>([]);
  const [cropping, setCropping] = useState<string | null>(null);
  const change = (mediaId: string, changes: Partial<Page>) =>
    setPages((now) =>
      now.map((page) => (page.mediaId === mediaId ? { ...page, ...changes } : page)),
    );
  const open = pages.find((page) => page.mediaId === cropping) ?? null;
  return (
    <View style={styles.form}>
      {pages.map((page, index) => (
        <View key={page.mediaId} style={[styles.page, { borderColor: colors.line }]}>
          <View style={styles.thumb}>
            <Photo
              mediaId={page.mediaId}
              size="320"
              title=""
              style={[
                StyleSheet.absoluteFill,
                { transform: [{ rotate: `${page.turns * 90}deg` }] },
              ]}
            />
          </View>
          <View style={styles.grow}>
            <Text variant="bodyBold">{t('import.page', { number: index + 1 })}</Text>
            {page.crop ? (
              <Text variant="small" color="inkMuted">
                {t('import.cropped')}
              </Text>
            ) : null}
          </View>
          <IconButton
            kind="quiet"
            icon="rotate"
            label={t('import.turn', { number: index + 1 })}
            onPress={() => change(page.mediaId, { turns: (page.turns + 1) % 4, crop: null })}
          />
          <IconButton
            kind="quiet"
            icon="crop"
            label={t('import.cropPage', { number: index + 1 })}
            onPress={() => setCropping(page.mediaId)}
          />
          <IconButton
            kind="quiet"
            icon="trash"
            label={`${t('common.remove')} ${t('import.page', { number: index + 1 })}`}
            onPress={() => setPages((now) => now.filter((other) => other !== page))}
          />
        </View>
      ))}
      {pages.length < MAX_PAGES ? (
        <AddPhotos
          recipeId={null}
          onAdded={(ids) =>
            setPages((now) =>
              [...now, ...ids.map((mediaId) => ({ mediaId, turns: 0, crop: null }))].slice(
                0,
                MAX_PAGES,
              ),
            )
          }
        />
      ) : null}
      <View style={styles.start}>
        <Button
          kind="primary"
          label={t('import.read')}
          disabled={pages.length === 0}
          onPress={() => {
            start('photo', { pages });
            setPages([]);
          }}
        />
      </View>
      <CropSheet
        key={cropping ?? ''}
        page={open}
        onClose={() => setCropping(null)}
        onChange={(crop) => open && change(open.mediaId, { crop })}
      />
    </View>
  );
}

function UrlForm() {
  const { t } = useTranslation();
  const start = useStart();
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
  const start = useStart();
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

const errorCodes = [
  'ai_unavailable',
  'ai_failed',
  'ai_refused',
  'ai_limit',
  'page_unreachable',
  'no_recipe_found',
  'upload_failed',
] as const;

const kindIcons: Record<ImportKind, IconName> = { photo: 'camera', url: 'link', text: 'document' };

function ImportList() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const items = useImports();
  const store = useImportStore();
  if (items.length === 0) return null;

  function stateText(item: PendingImport) {
    if (item.state === 'failed') {
      const code = errorCodes.find((known) => known === item.error) ?? 'ai_failed';
      return t(`import.errors.${code}`);
    }
    if (item.state === 'waiting' && item.kind === 'photo') return t('import.uploading');
    return t(`import.states.${item.state}`);
  }

  function name(item: PendingImport) {
    if (item.result?.title) return item.result.title;
    if (item.kind === 'photo') return t('import.pages', { count: item.pages.length });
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
            <Icon name={kindIcons[item.kind]} color="inkMuted" />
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
                  store.update(item.id, { state: 'waiting', error: null, jobId: null })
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
  page: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    borderWidth: 1,
    borderRadius: radius.sheet,
    padding: space.sm,
  },
  thumb: { width: 64, height: 64, overflow: 'hidden', borderRadius: radius.control },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    borderBottomWidth: 1,
    paddingVertical: space.sm,
  },
  itemMain: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: space.md },
});
