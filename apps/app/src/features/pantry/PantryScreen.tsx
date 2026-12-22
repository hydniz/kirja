import { router } from 'expo-router';
import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { KeyboardAvoidingView, Platform, Pressable, StyleSheet, View } from 'react-native';
import { useServerFeatures } from '@/features/ai/features';
import { SwipeRow } from '@/features/library/SwipeRow';
import { useShopper } from '@/features/plan/use-plan';
import { useApp } from '@/features/session/AppProvider';
import { useAmountText } from '@/lib/amount';
import { formatDateOnly } from '@/lib/format';
import { useToday } from '@/lib/week';
import { useTheme } from '@/theme/theme';
import { space } from '@/theme/tokens';
import { Button, Chip, IconButton, Input, Screen, Section, Text, UndoBar, type Undo } from '@/ui';
import { PantrySheet } from './PantrySheet';
import { addToPantry, locations, removePantryItem, restorePantryItem } from './store';
import { urgentOf, usePantry, type StoredItem } from './use-pantry';

/** What is at home, by the place it is kept in. */
export function PantryScreen() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const { db } = useApp();
  const shopper = useShopper();
  const features = useServerFeatures();
  const today = useToday();
  const items = usePantry();
  const [text, setText] = useState('');
  const [openId, setOpenId] = useState<string | null>(null);
  const [undo, setUndo] = useState<Undo | null>(null);
  const clearUndo = useCallback(() => setUndo(null), []);
  const urgent = urgentOf(items ?? [], today);

  function remove({ item }: StoredItem) {
    setOpenId(null);
    void removePantryItem(db, item.id);
    setUndo({
      message: t('plan.removed', { title: item.text }),
      undo: () => void restorePantryItem(db, item.id),
    });
  }
  const open = items?.find(({ item }) => item.id === openId) ?? null;
  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      style={styles.page}
    >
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
              <Button
                kind="strong"
                label={t('pantry.cook')}
                onPress={() => router.push('/pantry/cook')}
              />
            </>
          }
        >
          {items?.length === 0 ? <Text color="inkMuted">{t('pantry.empty')}</Text> : null}
          {urgent.length > 0 ? (
            <Section title={t('pantry.soon')}>
              <View style={styles.chips}>
                {urgent.map(({ item }) => (
                  <Chip
                    key={item.id}
                    label={item.text}
                    selected={false}
                    onPress={() => setOpenId(item.id)}
                  />
                ))}
              </View>
            </Section>
          ) : null}
          {locations.map((place) => {
            const here = (items ?? []).filter(({ item }) => item.location === place);
            if (here.length === 0) return null;
            return (
              <Section key={place} title={t(`pantry.places.${place}`)}>
                <View>
                  {here.map((entry) => (
                    <SwipeRow
                      key={entry.item.id}
                      actions={[
                        {
                          label: t('common.remove'),
                          icon: 'trash',
                          tone: 'accent',
                          onPress: () => remove(entry),
                        },
                      ]}
                    >
                      <Row entry={entry} onPress={() => setOpenId(entry.item.id)} />
                    </SwipeRow>
                  ))}
                </View>
              </Section>
            );
          })}
        </Screen>
        <UndoBar undo={undo} undoLabel={t('common.undo')} onDone={clearUndo} />
      </View>
      <View style={[styles.add, { borderTopColor: colors.line }]}>
        <Input
          label={t('pantry.addItem')}
          hideLabel
          icon="plus"
          value={text}
          onChangeText={setText}
          submitBehavior="submit"
          returnKeyType="done"
          maxLength={200}
          onSubmitEditing={() => {
            if (!shopper || text.trim() === '') return;
            void addToPantry(db, shopper, text, null);
            setText('');
          }}
        />
      </View>
      <PantrySheet
        entry={open}
        onClose={() => setOpenId(null)}
        onRemove={() => open && remove(open)}
      />
    </KeyboardAvoidingView>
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
        { borderBottomColor: colors.line },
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
    borderBottomWidth: 1,
  },
  pressed: { opacity: 0.6 },
  meta: { flexDirection: 'row', flexWrap: 'wrap', columnGap: space.md },
  add: {
    width: '100%',
    maxWidth: 760,
    alignSelf: 'center',
    borderTopWidth: 1,
    paddingHorizontal: space.xl,
    paddingVertical: space.md,
  },
});
