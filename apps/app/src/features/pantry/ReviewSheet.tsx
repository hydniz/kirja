import { dayOf } from '@kirja/core';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { useShopper } from '@/features/plan/use-plan';
import { useApp } from '@/features/session/AppProvider';
import { useAmountText } from '@/lib/amount';
import { formatDateOnly } from '@/lib/format';
import { useToday } from '@/lib/week';
import { useTheme } from '@/theme/theme';
import { space } from '@/theme/tokens';
import { Button, Sheet, Text } from '@/ui';
import { confirmPantryItem, removePantryItems } from './store';
import type { StoredItem } from './use-pantry';

export interface Removed {
  ids: string[];
  /** What went on the shopping list because of it. */
  listed: string[];
}

interface ReviewSheetProps {
  open: boolean;
  /** Things that are probably used up or spoiled. */
  items: readonly StoredItem[];
  /** With everything that was removed meanwhile. */
  onClose: (removed: Removed) => void;
}

/** A quick look at what is probably no longer there. */
export function ReviewSheet({ open, items, onClose }: ReviewSheetProps) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const { db } = useApp();
  const shopper = useShopper();
  const today = useToday();
  const amountText = useAmountText();
  const [removed, setRemoved] = useState<Removed>({ ids: [], listed: [] });

  async function remove(id: string) {
    if (!shopper) return;
    const listed = await removePantryItems(db, shopper, [id]);
    setRemoved((now) => ({ ids: [...now.ids, id], listed: [...now.listed, ...listed] }));
  }
  function close() {
    onClose(removed);
    setRemoved({ ids: [], listed: [] });
  }
  const reasonOf = ({ item, doubt }: StoredItem) =>
    doubt === 'expired'
      ? t('pantry.expiredOn', { date: formatDateOnly(item.expiresOn!) })
      : doubt === 'opened'
        ? t('pantry.openedSince', { date: formatDateOnly(item.openedOn!) })
        : item.expiresIsGuess && item.expiresOn && item.expiresOn < today
          ? t('pantry.guessOver', { date: formatDateOnly(item.expiresOn) })
          : t('pantry.untouchedSince', { date: formatDateOnly(dayOf(item.updatedAt)) });
  return (
    <Sheet open={open} onClose={close} title={t('pantry.stillThere')}>
      <View>
        {items.map((entry) => {
          const { item, product } = entry;
          const amount = amountText(item, product);
          return (
            <View key={item.id} style={[styles.row, { borderTopColor: colors.line }]}>
              <View style={styles.text}>
                <Text>{amount ? `${item.text}, ${amount}` : item.text}</Text>
                <Text variant="meta" color="inkMuted">
                  {reasonOf(entry)}
                </Text>
              </View>
              <View style={styles.buttons}>
                <Button
                  label={t('pantry.keep')}
                  aria-label={`${item.text}: ${t('pantry.keep')}`}
                  onPress={() => void confirmPantryItem(db, item.id, today)}
                />
                <Button
                  label={t('pantry.gone')}
                  aria-label={`${item.text}: ${t('pantry.gone')}`}
                  onPress={() => void remove(item.id)}
                />
              </View>
            </View>
          );
        })}
        {items.length === 0 ? <Text color="inkMuted">{t('pantry.allChecked')}</Text> : null}
      </View>
      <Button size="large" kind="primary" label={t('common.done')} onPress={close} />
    </Sheet>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: space.sm,
    minHeight: 64,
    paddingVertical: space.sm,
    borderTopWidth: 1,
  },
  text: { flexGrow: 1, flexBasis: 150, gap: 2 },
  buttons: { flexDirection: 'row', gap: space.sm },
});
