import type { Product } from '@kirja/core';
import { router } from 'expo-router';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { KeyboardAvoidingView, Platform, Pressable, StyleSheet, View } from 'react-native';
import { useApp } from '@/features/session/AppProvider';
import { SendSheet } from '@/features/send/SendSheet';
import { useCloseSync } from '@/features/session/use-close-sync';
import { useSettings } from '@/features/settings/use-settings';
import { readAmount, useAmountText, type CountedAmount } from '@/lib/amount';
import { IngredientSuggestions } from '@/features/catalog/IngredientSuggestions';
import { useShopper } from '@/features/plan/use-plan';
import { useStayAwake } from '@/lib/use-stay-awake';
import { useTheme } from '@/theme/theme';
import { radius, space } from '@/theme/tokens';
import {
  Spot,
  Button,
  Collapsed,
  Icon,
  IconButton,
  Input,
  Notice,
  Screen,
  Text,
  UndoBar,
  type Undo,
  type InputHandle,
} from '@/ui';
import { ItemSheet } from './ItemSheet';
import { ListsSheet } from './ListsSheet';
import {
  addTyped,
  boughtOf,
  changeBought,
  checkOff,
  removeItems,
  restoreItems,
  saveStore,
  uncheck,
  type Purchase,
} from './store';
import { SwipeItem } from './SwipeItem';
import { useListToSend } from './use-list-to-send';
import { useLearnedOrder } from './use-learned-order';
import { useShopping, type Shopping, type JustChecked, type ListedItem } from './use-shopping';

/** How long checked items stay in their place after the last one. */
const STAYS_FOR = { usually: 5000, calm: 20_000 };

export function ShoppingScreen() {
  useStayAwake();
  const { t } = useTranslation();
  const { colors, display } = useTheme();
  const { calm: isPatient, simple: isSimple } = display;
  const isRoomy = isSimple || isPatient;
  const staysFor = STAYS_FOR[isPatient ? 'calm' : 'usually'];
  const { db } = useApp();
  const shopper = useShopper();
  const toPantry = useSettings()?.purchasesToPantry ?? true;
  const [listId, setListId] = useState<string | null>(null);
  const [just, setJust] = useState<JustChecked>({});
  const [correcting, setCorrecting] = useState(false);
  const shopping = useShopping(listId, just);
  const learned = useLearnedOrder(shopping);
  const [text, setText] = useState('');
  const input = useRef<InputHandle>(null);
  const [choosing, setChoosing] = useState(false);
  const [sending, setSending] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);
  const [undo, setUndo] = useState<Undo | null>(null);
  const clearUndo = useCallback(() => setUndo(null), []);

  useCloseSync();

  useEffect(() => {
    if (correcting || Object.keys(just).length === 0) return;
    const timer = setTimeout(() => setJust({}), staysFor);
    return () => clearTimeout(timer);
  }, [just, correcting, staysFor]);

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

  function add() {
    if (!shopper || text.trim() === '') return;
    void addTyped(db, shopper, shopping?.list?.id ?? null, text);
    setText('');
  }

  function remove(items: readonly ListedItem[], message: string) {
    const ids = items.map(({ item }) => item.id);
    setOpenId(null);
    void removeItems(db, ids);
    setUndo({ message, undo: () => void restoreItems(db, ids) });
  }

  function sortAsWalked() {
    if (!shopper || !learned) return;
    const { store, order } = learned;
    if (!store) {
      router.push({
        pathname: '/shopping/store',
        params: { order: order.join(), ...(shopping?.list ? { list: shopping.list.id } : {}) },
      });
      return;
    }
    const before = { name: store.name, aisleOrder: store.aisleOrder };
    const save = (values: typeof before) => saveStore(db, shopper.householdId, store.id, values);
    void save({ ...before, aisleOrder: order });
    setUndo({ message: t('shopping.walkSorted'), undo: () => void save(before) });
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
            isSimple ? null : (
              <Spot name="shopping.lists">
                <IconButton
                  icon="more"
                  label={t('shopping.lists')}
                  onPress={() => setChoosing(true)}
                />
              </Spot>
            )
          }
        >
          {shopping && all.length === 0 ? (
            <Text color="inkMuted">{t('shopping.empty')}</Text>
          ) : null}
          {learned && !isSimple && Object.keys(just).length === 0 ? (
            <Notice text={t('shopping.walk')}>
              <View style={styles.answers}>
                <Button label={t('shopping.walkSort')} onPress={sortAsWalked} />
                <Button kind="quiet" label={t('shopping.walkKeep')} onPress={learned.decline} />
              </View>
            </Notice>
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
        <Spot name="shopping.add" style={[styles.grow, styles.adding]}>
          <IngredientSuggestions
            text={text}
            onPick={(next) => {
              setText(next);
              input.current?.focus();
            }}
          />
          <View style={isRoomy ? styles.adding : styles.addRow}>
            <View style={!isRoomy && styles.grow}>
              <Input
                ref={input}
                label={t('shopping.addItem')}
                hideLabel
                icon="plus"
                // Without a household there is no list yet, what is typed would go nowhere.
                editable={shopper !== null}
                value={text}
                onChangeText={setText}
                submitBehavior="submit"
                returnKeyType="done"
                maxLength={200}
                onSubmitEditing={add}
              />
            </View>
            {text.trim() !== '' ? (
              <Button
                size={isRoomy ? 'large' : undefined}
                kind="primary"
                label={t('common.add')}
                onPress={add}
              />
            ) : null}
          </View>
        </Spot>
      </View>
      <ItemSheet
        entry={open}
        onClose={() => setOpenId(null)}
        onRemove={() => open && remove([open], t('plan.removed', { title: open.item.text }))}
      />
      {shopping ? (
        <SendShopping open={sending} onClose={() => setSending(false)} shopping={shopping} />
      ) : null}
      <ListsSheet
        open={choosing}
        onClose={() => setChoosing(false)}
        shopping={shopping}
        onSend={() => {
          setChoosing(false);
          setSending(true);
        }}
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
    <View style={[styles.row, { borderBottomColor: colors.rowLine }]}>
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
          {item.note ? (
            <Text variant="small" color={isDone ? 'inkMuted' : 'ink'}>
              {item.note}
            </Text>
          ) : null}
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

function SendShopping({
  shopping,
  ...sheet
}: {
  open: boolean;
  onClose: () => void;
  shopping: Shopping;
}) {
  const { t } = useTranslation();
  return (
    <SendSheet
      {...sheet}
      title={t('shopping.send')}
      hint={t('shopping.sendHint')}
      list={useListToSend(shopping)}
    />
  );
}

const styles = StyleSheet.create({
  adding: { gap: space.sm },
  addRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  answers: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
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
