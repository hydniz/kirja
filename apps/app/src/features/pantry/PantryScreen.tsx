import type { PantryItem } from '@kirja/contracts';
import { dayOf } from '@kirja/core';
import { router } from 'expo-router';
import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';
import { useServerFeatures } from '@/features/ai/features';
import { FindsSheet } from '@/features/catalog/FindsSheet';
import { SwipeRow } from '@/features/library/SwipeRow';
import { useShopper } from '@/features/plan/use-plan';
import { useApp } from '@/features/session/AppProvider';
import { useAmountText } from '@/lib/amount';
import { formatDateOnly } from '@/lib/format';
import { useToday } from '@/lib/week';
import { useTheme } from '@/theme/theme';
import { space } from '@/theme/tokens';
import {
  Button,
  IconButton,
  ListRow,
  Screen,
  Section,
  Sheet,
  Spot,
  Text,
  UndoBar,
  type Undo,
} from '@/ui';
import { PantrySheet, type PantryTarget } from './PantrySheet';
import { PlaceCard } from './PlaceCard';
import { ReviewSheet, type Removed } from './ReviewSheet';
import { Staples } from './Staples';
import { locations, removePantryItems, restorePantryItems } from './store';
import { urgentOf, usePantry, type StoredItem } from './use-pantry';

const WHEN_WIDTH = 132;

/** What is at home, by the place it is kept in. */
export function PantryScreen() {
  const { t } = useTranslation();
  const { db } = useApp();
  const shopper = useShopper();
  const features = useServerFeatures();
  const today = useToday();
  const items = usePantry();
  const [target, setTarget] = useState<PantryTarget | null>(null);
  const [finds, setFinds] = useState<string | null>(null);
  const [undo, setUndo] = useState<Undo | null>(null);
  const clearUndo = useCallback(() => setUndo(null), []);
  const urgent = urgentOf(items ?? [], today);
  const [menu, setMenu] = useState(false);
  const [reviewing, setReviewing] = useState(false);
  const doubtful = (items ?? []).filter(({ doubt }) => doubt !== null);

  function offerUndo(message: string, { ids, listed }: Removed) {
    setUndo({ message, undo: () => void restorePantryItems(db, ids, listed) });
  }
  const go = (path: '/pantry/cook' | '/pantry/scan') => {
    setMenu(false);
    router.push(path);
  };
  async function remove(item: PantryItem) {
    if (!shopper) return;
    setTarget(null);
    const listed = await removePantryItems(db, shopper, [item.id]);
    offerUndo(t('plan.removed', { title: item.text }), { ids: [item.id], listed });
  }
  return (
    <View style={styles.page}>
      <Screen
        wide
        title={t('pantry.title')}
        actions={
          <>
            <Spot name="pantry.more">
              <IconButton
                icon="more"
                label={t('common.more')}
                aria-haspopup="dialog"
                onPress={() => setMenu(true)}
              />
            </Spot>
            <Spot name="pantry.add">
              <Button
                kind="primary"
                icon="plus"
                label={t('pantry.add')}
                onPress={() => setTarget({ kind: 'new', location: null })}
              />
            </Spot>
          </>
        }
      >
        {doubtful.length > 0 ? (
          <View style={styles.chips}>
            <Spot name="pantry.review">
              <Button
                label={t('pantry.review', { count: doubtful.length })}
                aria-haspopup="dialog"
                onPress={() => setReviewing(true)}
              />
            </Spot>
          </View>
        ) : null}
        {urgent.length > 0 ? (
          <Section
            title={t('pantry.soon')}
            action={<Button label={t('pantry.cook')} onPress={() => router.push('/pantry/cook')} />}
          >
            <View>
              {urgent.map((entry) => (
                <UrgentRow
                  key={entry.item.id}
                  entry={entry}
                  onPress={() => setTarget({ kind: 'item', item: entry.item })}
                />
              ))}
            </View>
          </Section>
        ) : null}
        <View style={styles.places}>
          {locations.map((place) => {
            const here = (items ?? []).filter(({ item }) => item.location === place);
            const name = t(`pantry.places.${place}`);
            return (
              <View key={place} style={styles.place}>
                <PlaceCard
                  title={name}
                  count={here.length}
                  action={
                    <IconButton
                      kind="quiet"
                      icon="plus"
                      label={`${name}: ${t('pantry.add')}`}
                      onPress={() => setTarget({ kind: 'new', location: place })}
                    />
                  }
                >
                  {here.map((entry) => (
                    <SwipeRow
                      key={entry.item.id}
                      actions={[
                        {
                          label: t('common.remove'),
                          icon: 'trash',
                          tone: 'danger',
                          onPress: () => void remove(entry.item),
                        },
                      ]}
                    >
                      <Row
                        entry={entry}
                        onPress={() => setTarget({ kind: 'item', item: entry.item })}
                      />
                    </SwipeRow>
                  ))}
                </PlaceCard>
              </View>
            );
          })}
        </View>
        <Staples />
      </Screen>
      <UndoBar undo={undo} undoLabel={t('common.undo')} onDone={clearUndo} />
      <Sheet open={menu} onClose={() => setMenu(false)} title={t('pantry.title')}>
        <ListRow icon="recipes" label={t('pantry.cook')} onPress={() => go('/pantry/cook')} />
        {features?.aiPhotoImport ? (
          <ListRow icon="camera" label={t('pantry.scan')} onPress={() => go('/pantry/scan')} />
        ) : null}
      </Sheet>
      <PantrySheet
        target={target}
        onClose={() => setTarget(null)}
        onRemove={() => target?.kind === 'item' && void remove(target.item)}
        onFinds={(name) => {
          setTarget(null);
          setFinds(name);
        }}
      />
      <ReviewSheet
        open={reviewing}
        items={doubtful}
        onClose={(removed) => {
          setReviewing(false);
          const count = removed.ids.length;
          if (count > 0) offerUndo(t('pantry.removedMany', { count }), removed);
        }}
      />
      <FindsSheet name={finds} onClose={() => setFinds(null)} />
    </View>
  );
}

function useExpiryText() {
  const { t } = useTranslation();
  return ({ item, daysLeft }: StoredItem): string | null => {
    if (!item.expiresOn || daysLeft === null) return null;
    const isGuess = Boolean(item.expiresIsGuess);
    if (daysLeft < 0) return t(isGuess ? 'pantry.guessExpired' : 'pantry.expired');
    if (daysLeft === 0) return t(isGuess ? 'pantry.guessToday' : 'pantry.today');
    if (daysLeft <= 7) {
      return t(isGuess ? 'pantry.guessDaysLeft' : 'pantry.daysLeft', { count: daysLeft });
    }
    return t(isGuess ? 'pantry.guessUntil' : 'pantry.until', {
      date: formatDateOnly(item.expiresOn),
    });
  };
}

/** How long something keeps comes first, because that is what the list is about. */
function UrgentRow({ entry, onPress }: { entry: StoredItem; onPress: () => void }) {
  const { t } = useTranslation();
  const { colors, scale } = useTheme();
  const amountText = useAmountText();
  const expiryText = useExpiryText();
  const { item, product } = entry;
  const since = formatDateOnly(item.openedOn ?? dayOf(item.createdAt));
  const when =
    expiryText(entry) ??
    t(item.openedOn ? 'pantry.openedSince' : 'pantry.hereSince', { date: since });
  return (
    <Pressable
      role="button"
      onPress={onPress}
      style={({ pressed }) => [
        styles.urgent,
        { borderBottomColor: colors.rowLine },
        pressed && styles.pressed,
      ]}
    >
      <Text variant="bodyBold" color="danger" style={{ width: WHEN_WIDTH * scale }}>
        {when}
      </Text>
      <Text style={styles.name}>{item.text}</Text>
      <Text variant="small" color="inkMuted">
        {amountText(item, product)}
      </Text>
    </Pressable>
  );
}

function Row({ entry, onPress }: { entry: StoredItem; onPress: () => void }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const amountText = useAmountText();
  const expiry = useExpiryText()(entry);
  const { item, product, daysLeft } = entry;
  return (
    <Pressable
      role="button"
      onPress={onPress}
      style={({ pressed }) => [
        styles.row,
        { backgroundColor: colors.surface, borderTopColor: colors.rowLine },
        pressed && styles.pressed,
      ]}
    >
      <View style={styles.grow}>
        <Text>{item.text}</Text>
        {item.expiresOn || item.openedOn ? (
          <View style={styles.meta}>
            {expiry && daysLeft !== null ? (
              <Text variant="meta" color={daysLeft <= 3 ? 'danger' : 'inkMuted'}>
                {expiry}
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
  // Next to each other where there is room, below each other on phones.
  places: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-start', gap: space.lg },
  place: { flexGrow: 1, flexBasis: 300 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    minHeight: 56,
    paddingVertical: space.sm,
    borderTopWidth: 1,
  },
  urgent: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    minHeight: 44,
    paddingVertical: space.xs,
    borderBottomWidth: 1,
  },
  name: { flexShrink: 1 },
  pressed: { opacity: 0.6 },
  meta: { flexDirection: 'row', flexWrap: 'wrap', columnGap: space.md },
});
