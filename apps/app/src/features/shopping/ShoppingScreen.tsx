import type { Product } from '@kirja/core';
import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { KeyboardAvoidingView, Platform, Pressable, StyleSheet, View } from 'react-native';
import { useApp } from '@/features/session/AppProvider';
import { useSettings } from '@/features/settings/use-settings';
import { readAmount, useAmountText, type CountedAmount } from '@/lib/amount';
import { IngredientSuggestions } from '@/features/catalog/IngredientSuggestions';
import { useShopper } from '@/features/plan/use-plan';
import { useTheme } from '@/theme/theme';
import { radius, space } from '@/theme/tokens';
import {
  Spot,
  Button,
  Collapsed,
  Icon,
  IconButton,
  Input,
  Screen,
  Text,
  UndoBar,
  type Undo,
  type InputHandle,
} from '@/ui';
import { ItemSheet } from './ItemSheet';
import { ListsSheet } from './ListsSheet';
import { SendSheet } from './SendSheet';
import {
  addTyped,
  boughtOf,
  changeBought,
  checkOff,
  removeItems,
  restoreItems,
  uncheck,
  type Purchase,
} from './store';
import { SwipeItem } from './SwipeItem';
import { useShopping, type JustChecked, type ListedItem } from './use-shopping';

/** While someone looks at the list, others may be checking things off in the store. */
const SYNC_EVERY_MS = 5000;

/** How long checked items stay in their place after the last one. */
const STAYS_FOR = 5000;

export function ShoppingScreen() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const { db, sync } = useApp();
  const shopper = useShopper();
  const toPantry = useSettings()?.purchasesToPantry ?? true;
  const [listId, setListId] = useState<string | null>(null);
  const [just, setJust] = useState<JustChecked>({});
  const [correcting, setCorrecting] = useState(false);
  const shopping = useShopping(listId, just);
  const [text, setText] = useState('');
  const input = useRef<InputHandle>(null);
  const [choosing, setChoosing] = useState(false);
  const [sending, setSending] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);
  const [undo, setUndo] = useState<Undo | null>(null);
  const clearUndo = useCallback(() => setUndo(null), []);

  useFocusEffect(
    useCallback(() => {
      sync.request(0);
      const timer = setInterval(() => sync.request(0), SYNC_EVERY_MS);
      return () => clearInterval(timer);
    }, [sync]),
  );

  useEffect(() => {
    if (correcting || Object.keys(just).length === 0) return;
    const timer = setTimeout(() => setJust({}), STAYS_FOR);
    return () => clearTimeout(timer);
  }, [just, correcting]);

  function check({ item, remaining }: ListedItem) {
    if (!shopper) return;
    setUndo(null);
    setJust({ ...just, [item.id]: remaining?.covered ? 'home' : 'open' });
    // What is at home already was not bought.
    const amount: Purchase = {
      quantity: remaining && !remaining.covered ? remaining.quantity : item.quantity,
      unit: item.unit,
    };
    void checkOff(db, shopper, item.id, amount, toPantry);
  }

  function remove(items: readonly ListedItem[], message: string) {
    const ids = items.map(({ item }) => item.id);
    setOpenId(null);
    void removeItems(db, ids);
    setUndo({ message, undo: () => void restoreItems(db, ids) });
  }

  const all = shopping
    ? [...shopping.groups.flatMap((group) => group.items), ...shopping.atHome, ...shopping.done]
    : [];
  const open = all.find(({ item }) => item.id === openId) ?? null;
  const first = shopping?.groups[0]?.items[0];
  const row = (entry: ListedItem) => {
    const { item } = entry;
    const isDone = item.checkedAt !== null;
    const toggle = () => (isDone ? void uncheck(db, item.id) : check(entry));
    const swipe = (
      <SwipeItem
        key={item.id}
        onCheck={toggle}
        onRemove={() => remove([entry], t('plan.removed', { title: item.text }))}
      >
        <ItemRow entry={entry} onCheck={toggle} onOpen={() => setOpenId(item.id)}>
          {isDone ? (
            <BoughtField
              amount={boughtOf(item)}
              product={entry.product}
              onFocusChange={setCorrecting}
              onSave={(amount) => shopper && void changeBought(db, shopper, item.id, amount)}
            />
          ) : null}
        </ItemRow>
      </SwipeItem>
    );
    return entry === first ? (
      <Spot key={item.id} name="shopping.row">
        {swipe}
      </Spot>
    ) : (
      swipe
    );
  };
  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      style={styles.page}
    >
      <View style={styles.page}>
        <Screen
          title={shopping?.list?.name || t('shopping.title')}
          actions={
            <>
              <IconButton
                icon="share"
                label={t('shopping.send')}
                disabled={!shopping || shopping.groups.length === 0}
                aria-haspopup="dialog"
                onPress={() => setSending(true)}
              />
              <Spot name="shopping.lists">
                <IconButton
                  icon="more"
                  label={t('shopping.lists')}
                  onPress={() => setChoosing(true)}
                />
              </Spot>
            </>
          }
        >
          {shopping && all.length === 0 ? (
            <Text color="inkMuted">{t('shopping.empty')}</Text>
          ) : null}
          {shopping?.groups.map(({ aisle, items }) => (
            <View key={aisle}>
              <Text variant="overline" color="inkMuted" role="heading" aria-level={2}>
                {t(`aisles.${aisle}` as 'aisles.other')}
              </Text>
              {items.map(row)}
            </View>
          ))}
          {shopping && shopping.atHome.length > 0 ? (
            <Collapsed title={t('shopping.home')} count={shopping.atHome.length}>
              {shopping.atHome.map(row)}
            </Collapsed>
          ) : null}
          {shopping && shopping.done.length > 0 ? (
            <Collapsed
              title={t('shopping.done')}
              count={shopping.done.length}
              action={
                <Button
                  kind="quiet"
                  label={t('shopping.clear')}
                  onPress={() => remove(shopping.done, t('shopping.cleared'))}
                />
              }
            >
              {shopping.done.map((entry) => (
                <ItemRow
                  key={entry.item.id}
                  entry={entry}
                  onCheck={() => void uncheck(db, entry.item.id)}
                  onOpen={() => setOpenId(entry.item.id)}
                />
              ))}
            </Collapsed>
          ) : null}
        </Screen>
        <UndoBar undo={undo} undoLabel={t('common.undo')} onDone={clearUndo} />
      </View>
      <View style={[styles.add, { borderTopColor: colors.line }]}>
        <Spot name="shopping.add" style={styles.grow}>
          <IngredientSuggestions
            text={text}
            onPick={(next) => {
              setText(next);
              input.current?.focus();
            }}
          />
          <Input
            ref={input}
            label={t('shopping.addItem')}
            hideLabel
            icon="plus"
            value={text}
            onChangeText={setText}
            submitBehavior="submit"
            returnKeyType="done"
            maxLength={200}
            onSubmitEditing={() => {
              if (!shopper || text.trim() === '') return;
              void addTyped(db, shopper, shopping?.list?.id ?? null, text);
              setText('');
            }}
          />
        </Spot>
      </View>
      <ItemSheet
        entry={open}
        onClose={() => setOpenId(null)}
        onRemove={() => open && remove([open], t('plan.removed', { title: open.item.text }))}
      />
      {shopping ? (
        <SendSheet open={sending} onClose={() => setSending(false)} shopping={shopping} />
      ) : null}
      <ListsSheet
        open={choosing}
        onClose={() => setChoosing(false)}
        shopping={shopping}
        onChoose={setListId}
      />
    </KeyboardAvoidingView>
  );
}

function ItemRow({
  entry: { item, product, remaining },
  onCheck,
  onOpen,
  children,
}: {
  entry: ListedItem;
  onCheck: () => void;
  onOpen: () => void;
  /** Takes the place of the amount. */
  children?: ReactNode;
}) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const amountText = useAmountText();
  const isDone = item.checkedAt !== null;
  const own = { quantity: item.quantity, unit: item.unit };
  const shown = isDone
    ? boughtOf(item)
    : remaining?.partly
      ? { quantity: remaining.quantity, unit: item.unit }
      : own;
  const titles = [...new Set(item.sources.map((source) => source.title).filter(Boolean))];
  return (
    <View style={[styles.row, { borderBottomColor: colors.line }]}>
      <Pressable
        role="checkbox"
        aria-checked={isDone}
        aria-label={t('shopping.check', { name: item.text })}
        onPress={onCheck}
        style={styles.checkArea}
      >
        <View
          style={[
            styles.box,
            { borderColor: isDone ? colors.positive : colors.lineStrong },
            isDone && { backgroundColor: colors.positive },
          ]}
        >
          {isDone ? <Icon name="check" size={18} color="positiveInk" /> : null}
        </View>
      </Pressable>
      <Pressable
        role="button"
        onPress={onOpen}
        style={({ pressed }) => [styles.main, pressed && styles.pressed]}
      >
        <View style={styles.grow}>
          <Text color={isDone ? 'inkMuted' : 'ink'} style={isDone && styles.struck}>
            {item.text}
          </Text>
          {titles.length > 0 ? (
            <Text variant="meta" color="inkMuted" numberOfLines={1}>
              {titles.join(', ')}
            </Text>
          ) : null}
        </View>
        {children ? null : (
          <View style={styles.amounts}>
            <Text variant={isDone ? 'body' : 'bodyBold'} color={isDone ? 'inkMuted' : 'ink'}>
              {amountText(shown, product)}
            </Text>
            {remaining?.partly ? (
              <Text variant="meta" color="inkMuted">
                {t('shopping.needed', { amount: amountText(own, product) })}
              </Text>
            ) : null}
          </View>
        )}
      </Pressable>
      {children}
    </View>
  );
}

/** What went into the bag, in the row that was just checked off. */
function BoughtField({
  amount,
  product,
  onFocusChange,
  onSave,
}: {
  amount: CountedAmount;
  product: Product;
  onFocusChange: (focused: boolean) => void;
  onSave: (amount: CountedAmount) => void;
}) {
  const { t } = useTranslation();
  const amountText = useAmountText();
  const [saved, setSaved] = useState(() => amountText(amount, product));
  const [text, setText] = useState(saved);
  return (
    <View style={styles.bought}>
      <Text variant="meta" color="inkMuted" aria-hidden>
        {t('shopping.bought')}
      </Text>
      <View style={styles.boughtField}>
        <Input
          label={t('shopping.bought')}
          hideLabel
          alignEnd
          placeholder=""
          value={text}
          selectTextOnFocus
          returnKeyType="done"
          onFocus={() => onFocusChange(true)}
          onChangeText={setText}
          onBlur={() => {
            onFocusChange(false);
            if (text === saved) return;
            const next = readAmount(text);
            // What is no amount goes back to the last one.
            if (!next) return setText(saved);
            setSaved(text);
            onSave(next);
          }}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1 },
  grow: { flex: 1 },
  row: { flexDirection: 'row', alignItems: 'stretch', borderBottomWidth: 1, minHeight: 60 },
  checkArea: { width: 48, justifyContent: 'center' },
  box: {
    width: 28,
    height: 28,
    borderWidth: 2,
    borderRadius: radius.control,
    alignItems: 'center',
    justifyContent: 'center',
  },
  main: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    paddingVertical: space.sm,
  },
  pressed: { opacity: 0.6 },
  struck: { textDecorationLine: 'line-through' },
  amounts: { alignItems: 'flex-end' },
  add: {
    width: '100%',
    borderTopWidth: 1,
    flexDirection: 'row',
    alignSelf: 'center',
    maxWidth: 760,
    paddingHorizontal: space.xl,
    paddingVertical: space.md,
  },
  bought: { flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingLeft: space.sm },
  boughtField: { width: 104 },
});
