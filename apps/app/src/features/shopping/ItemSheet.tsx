import { aisles, isTyped } from '@kirja/core';
import { router } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { useShopper } from '@/features/plan/use-plan';
import { useApp } from '@/features/session/AppProvider';
import { readAmount, useAmountText, type CountedAmount } from '@/lib/amount';
import { space } from '@/theme/tokens';
import { Button, Chip, Field, Input, ListRow, Sheet, Switch } from '@/ui';
import { boughtOf, changeAmount, changeBought, setAisle, setIgnorePantry, setNote } from './store';
import type { ListedItem } from './use-shopping';

interface ItemSheetProps {
  entry: ListedItem | null;
  onClose: () => void;
  onRemove: () => void;
}

/** Where an item comes from and what can be changed about it. */
export function ItemSheet({ entry, onClose, onRemove }: ItemSheetProps) {
  return (
    <Sheet open={entry !== null} onClose={onClose} title={entry?.item.text ?? ''}>
      {entry ? (
        <Details
          key={`${entry.item.id}/${entry.item.checkedAt}`}
          entry={entry}
          onClose={onClose}
          onRemove={onRemove}
        />
      ) : null}
    </Sheet>
  );
}

function Details({ entry, onClose, onRemove }: ItemSheetProps & { entry: ListedItem }) {
  const { t } = useTranslation();
  const { db } = useApp();
  const shopper = useShopper();
  const amountText = useAmountText();
  const { item, product, aisle } = entry;
  const isDone = item.checkedAt !== null;
  const typed = item.sources.every(isTyped);
  const own: CountedAmount = { quantity: item.quantity, unit: item.unit };
  return (
    <View style={styles.form}>
      {isDone ? (
        <AmountField
          label={t('shopping.bought')}
          value={boughtOf(item)}
          onChange={(amount) => shopper && void changeBought(db, shopper, item.id, amount)}
        />
      ) : typed ? (
        <AmountField
          label={t('shopping.amount')}
          value={own}
          onChange={(amount) => void changeAmount(db, item, amount)}
        />
      ) : null}
      <NoteField value={item.note ?? ''} onChange={(note) => void setNote(db, item.id, note)} />
      {typed ? null : (
        <Field label={t('shopping.for')}>
          <View>
            {item.sources.map((source, index) => (
              <ListRow
                key={index}
                label={source.title || t('shopping.typed')}
                value={amountText(source, product)}
                onPress={
                  source.recipeId
                    ? () => {
                        onClose();
                        router.push(`/recipe/${source.recipeId}`);
                      }
                    : undefined
                }
              />
            ))}
          </View>
        </Field>
      )}
      {typed || isDone ? null : (
        <Switch
          label={t('shopping.usePantry')}
          value={!item.ignorePantry}
          onChange={(value) => void setIgnorePantry(db, item.id, !value)}
        />
      )}
      <Field label={t('shopping.aisle')}>
        <View role="radiogroup" aria-label={t('shopping.aisle')} style={styles.chips}>
          {aisles.map((name) => (
            <Chip
              key={name}
              single
              label={t(`aisles.${name}`)}
              selected={name === aisle}
              onPress={() => shopper && void setAisle(db, shopper, item, name)}
            />
          ))}
        </View>
      </Field>
      <Button size="large" icon="trash" label={t('common.remove')} onPress={onRemove} />
    </View>
  );
}

/** Which one to take, for whoever stands in front of the shelf. */
function NoteField({ value, onChange }: { value: string; onChange: (note: string) => void }) {
  const { t } = useTranslation();
  const [text, setText] = useState(value);
  const [saved, setSaved] = useState(value);
  return (
    <Input
      label={t('shopping.note')}
      placeholder={t('shopping.noteExample')}
      value={text}
      maxLength={200}
      returnKeyType="done"
      onChangeText={setText}
      onBlur={() => {
        if (text === saved) return;
        setSaved(text);
        onChange(text);
      }}
    />
  );
}

/** An amount with its unit in one field. Saved when the field is left. */
export function AmountField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: CountedAmount;
  onChange: (amount: CountedAmount) => void;
}) {
  const { t } = useTranslation();
  const amountText = useAmountText();
  const [initial] = useState(() => amountText(value));
  const [text, setText] = useState(initial);
  const [saved, setSaved] = useState(initial);
  const isWrong = text !== saved && readAmount(text) === undefined;
  return (
    <Input
      label={label}
      value={text}
      error={isWrong ? t('shopping.badAmount') : undefined}
      selectTextOnFocus
      onChangeText={setText}
      onBlur={() => {
        const amount = readAmount(text);
        if (text === saved || !amount) return;
        setSaved(text);
        onChange(amount);
      }}
    />
  );
}

const styles = StyleSheet.create({
  form: { gap: space.lg, paddingTop: space.xs },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
});
