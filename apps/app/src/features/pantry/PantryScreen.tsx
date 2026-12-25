import type { PantryItem } from '@kirja/contracts';
import { router } from 'expo-router';
import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';
import { useServerFeatures } from '@/features/ai/features';
import { FindsSheet } from '@/features/catalog/FindsSheet';
import { SwipeRow } from '@/features/library/SwipeRow';
import { useApp } from '@/features/session/AppProvider';
import { useAmountText } from '@/lib/amount';
import { formatDateOnly } from '@/lib/format';
import { useToday } from '@/lib/week';
import { useTheme } from '@/theme/theme';
import { radius, space } from '@/theme/tokens';
import { Button, Chip, IconButton, Screen, Section, Text, UndoBar, type Undo } from '@/ui';
import { PantrySheet, type PantryTarget } from './PantrySheet';
import { locations, removePantryItem, restorePantryItem } from './store';
import { urgentOf, usePantry, type StoredItem } from './use-pantry';

/** What is at home, by the place it is kept in. */
export function PantryScreen() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const { db } = useApp();
  const features = useServerFeatures();
  const today = useToday();
  const items = usePantry();
  const [target, setTarget] = useState<PantryTarget | null>(null);
  const [finds, setFinds] = useState<string | null>(null);
  const [undo, setUndo] = useState<Undo | null>(null);
  const clearUndo = useCallback(() => setUndo(null), []);
  const urgent = urgentOf(items ?? [], today);

  function remove(item: PantryItem) {
    setTarget(null);
    void removePantryItem(db, item.id);
    setUndo({
      message: t('plan.removed', { title: item.text }),
      undo: () => void restorePantryItem(db, item.id),
    });
  }
  return (
    <View style={styles.page}>
      <Screen
        title={t('pantry.title')}
        actions={
          <>
            {features?.aiPhotoImport ? (
              <IconButton
                icon="camera"
                label={t('pantry.scan')}
                onPress={() => router.push('/pantry/scan')}
              />
            ) : null}
            <Button label={t('pantry.cook')} onPress={() => router.push('/pantry/cook')} />
            <Button
              kind="primary"
              icon="plus"
              label={t('pantry.add')}
              onPress={() => setTarget({ kind: 'new', location: null })}
            />
          </>
        }
      >
        {urgent.length > 0 ? (
          <Section title={t('pantry.soon')}>
            <View style={styles.chips}>
              {urgent.map(({ item }) => (
                <Chip
                  key={item.id}
                  label={item.text}
                  selected={false}
                  onPress={() => setTarget({ kind: 'item', item })}
                />
              ))}
            </View>
          </Section>
        ) : null}
        {locations.map((place) => {
          const here = (items ?? []).filter(({ item }) => item.location === place);
          const name = t(`pantry.places.${place}`);
          return (
            <View
              key={place}
              style={[styles.place, { backgroundColor: colors.surface, borderColor: colors.line }]}
            >
              <View style={styles.placeHead}>
                <Text variant="heading" role="heading" aria-level={2} style={styles.grow}>
                  {name}
                </Text>
                <Text variant="small" color="inkMuted">
                  {here.length > 0 ? String(here.length) : t('pantry.nothingHere')}
                </Text>
                <IconButton
                  kind="quiet"
                  icon="plus"
                  label={`${name}: ${t('pantry.add')}`}
                  onPress={() => setTarget({ kind: 'new', location: place })}
                />
              </View>
              {here.map((entry) => (
                <SwipeRow
                  key={entry.item.id}
                  actions={[
                    {
                      label: t('common.remove'),
                      icon: 'trash',
                      tone: 'accent',
                      onPress: () => remove(entry.item),
                    },
                  ]}
                >
                  <Row
                    entry={entry}
                    onPress={() => setTarget({ kind: 'item', item: entry.item })}
                  />
                </SwipeRow>
              ))}
            </View>
          );
        })}
      </Screen>
      <UndoBar undo={undo} undoLabel={t('common.undo')} onDone={clearUndo} />
      <PantrySheet
        target={target}
        onClose={() => setTarget(null)}
        onRemove={() => target?.kind === 'item' && remove(target.item)}
        onFinds={(name) => {
          setTarget(null);
          setFinds(name);
        }}
      />
      <FindsSheet name={finds} onClose={() => setFinds(null)} />
    </View>
  );
}

function Row({ entry, onPress }: { entry: StoredItem; onPress: () => void }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const amountText = useAmountText();
  const { item, product, daysLeft } = entry;
  return (
    <Pressable
      role="button"
      onPress={onPress}
      style={({ pressed }) => [
        styles.row,
        { backgroundColor: colors.surface, borderTopColor: colors.line },
        pressed && styles.pressed,
      ]}
    >
      <View style={styles.grow}>
        <Text>{item.text}</Text>
        {item.expiresOn || item.openedOn ? (
          <View style={styles.meta}>
            {daysLeft !== null && item.expiresOn ? (
              <Text variant="meta" color={daysLeft <= 3 ? 'accent' : 'inkMuted'}>
                {daysLeft < 0
                  ? t('pantry.expired')
                  : daysLeft === 0
                    ? t('pantry.today')
                    : daysLeft <= 7
                      ? t('pantry.daysLeft', { count: daysLeft })
                      : t('pantry.until', { date: formatDateOnly(item.expiresOn) })}
              </Text>
            ) : null}
            {item.openedOn ? (
              <Text variant="meta" color="inkMuted">
                {t('pantry.openedSince', { date: formatDateOnly(item.openedOn) })}
              </Text>
            ) : null}
          </View>
        ) : null}
      </View>
      <Text variant="bodyBold">{amountText(item, product)}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1 },
  grow: { flex: 1 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    minHeight: 56,
    paddingVertical: space.sm,
    borderTopWidth: 1,
  },
  pressed: { opacity: 0.6 },
  meta: { flexDirection: 'row', flexWrap: 'wrap', columnGap: space.md },
  place: {
    borderWidth: 1,
    borderRadius: radius.control,
    paddingHorizontal: space.lg,
    overflow: 'hidden',
  },
  placeHead: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 56 },
});
