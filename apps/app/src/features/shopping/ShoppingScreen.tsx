import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useEffectEvent, useState, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { KeyboardAvoidingView, Platform, Pressable, StyleSheet, View } from 'react-native';
import { useApp } from '@/features/session/AppProvider';
import { useSettings } from '@/features/settings/use-settings';
import { readAmount, useAmountText } from '@/lib/amount';
import { IngredientSuggestions } from '@/features/catalog/IngredientSuggestions';
import { useShopper } from '@/features/plan/use-plan';
import { useTheme } from '@/theme/theme';
import { radius, space } from '@/theme/tokens';
import {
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
import {
  addTyped,
  changeBought,
  checkOff,
  removeItems,
  restoreItems,
  uncheck,
  type Purchase,
} from './store';
import { SwipeItem } from './SwipeItem';
import { useShopping, type ListedItem } from './use-shopping';

/** While someone looks at the list, others may be checking things off in the store. */
const SYNC_EVERY_MS = 5000;

interface JustBought {
  itemId: string;
  name: string;
  /** As proposed, so that only what someone changes is read again. */
  proposed: string;
  text: string;
}

export function ShoppingScreen() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const { db, sync } = useApp();
  const shopper = useShopper();
  const amountText = useAmountText();
  const toPantry = useSettings()?.purchasesToPantry ?? true;
  const [listId, setListId] = useState<string | null>(null);
  const shopping = useShopping(listId);
  const [text, setText] = useState('');
  const input = useRef<InputHandle>(null);
  const [choosing, setChoosing] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);
  const [bought, setBought] = useState<JustBought | null>(null);
  const [undo, setUndo] = useState<Undo | null>(null);
  const clearUndo = useCallback(() => setUndo(null), []);

  useFocusEffect(
    useCallback(() => {
      sync.request(0);
      const timer = setInterval(() => sync.request(0), SYNC_EVERY_MS);
      return () => clearInterval(timer);
    }, [sync]),
  );

  /** Writes a corrected amount, if there is one. */
  function saveBought() {
    if (!bought || !shopper || bought.text === bought.proposed) return;
    const amount = readAmount(bought.text);
    if (!amount) return;
    setBought({ ...bought, proposed: bought.text });
    void changeBought(db, shopper, bought.itemId, amount);
  }

  function check({ item, product, remaining }: ListedItem) {
    if (!shopper) return;
    saveBought();
    setUndo(null);
    // What is at home already was not bought.
    const amount: Purchase = {
      quantity: remaining && !remaining.covered ? remaining.quantity : item.quantity,
      unit: item.unit,
    };
    const proposed = amountText(amount, product);
    setBought({ itemId: item.id, name: item.text, proposed, text: proposed });
    void checkOff(db, shopper, item.id, amount, toPantry);
  }

  function remove(items: readonly ListedItem[], message: string) {
    const ids = items.map(({ item }) => item.id);
    saveBought();
    setBought(null);
    setOpenId(null);
    void removeItems(db, ids);
    setUndo({ message, undo: () => void restoreItems(db, ids) });
  }

  const all = shopping
    ? [...shopping.groups.flatMap((group) => group.items), ...shopping.atHome, ...shopping.done]
    : [];
  const open = all.find(({ item }) => item.id === openId) ?? null;
  const row = (entry: ListedItem) => (
    <SwipeItem
      key={entry.item.id}
      onCheck={() => check(entry)}
      onRemove={() => remove([entry], t('plan.removed', { title: entry.item.text }))}
    >
      <ItemRow entry={entry} onCheck={() => check(entry)} onOpen={() => setOpenId(entry.item.id)} />
    </SwipeItem>
  );
  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      style={styles.page}
    >
      <View style={styles.page}>
        <Screen
          title={shopping?.list?.name || t('shopping.title')}
          actions={
            <IconButton icon="more" label={t('shopping.lists')} onPress={() => setChoosing(true)} />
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
                  onCheck={() => {
                    if (bought?.itemId === entry.item.id) setBought(null);
                    void uncheck(db, entry.item.id);
                  }}
                  onOpen={() => setOpenId(entry.item.id)}
                />
              ))}
            </Collapsed>
          ) : null}
        </Screen>
        {bought ? (
          <BoughtBar
            key={bought.itemId}
            bought={bought}
            onChange={(next) => setBought({ ...bought, text: next })}
            onSave={saveBought}
            onUndo={() => {
              setBought(null);
              void uncheck(db, bought.itemId);
            }}
            onDone={() => {
              saveBought();
              setBought(null);
            }}
          />
        ) : null}
        <UndoBar undo={undo} undoLabel={t('common.undo')} onDone={clearUndo} />
      </View>
      <View style={[styles.add, { borderTopColor: colors.line }]}>
        <View style={styles.grow}>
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
        </View>
      </View>
      <ItemSheet
        entry={open}
        onClose={() => setOpenId(null)}
        onRemove={() => open && remove([open], t('plan.removed', { title: open.item.text }))}
      />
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
}: {
  entry: ListedItem;
  onCheck: () => void;
  onOpen: () => void;
}) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const amountText = useAmountText();
  const isDone = item.checkedAt !== null;
  const own = { quantity: item.quantity, unit: item.unit };
  const shown = isDone
    ? item.boughtQuantity === null
      ? own
      : { quantity: item.boughtQuantity, unit: item.boughtUnit }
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
      </Pressable>
    </View>
  );
}

const SHOWN_FOR = 8000;

/** What went into the bag, right after checking it off. Goes away on its own unless it is used. */
function BoughtBar({
  bought,
  onChange,
  onSave,
  onUndo,
  onDone,
}: {
  bought: JustBought;
  onChange: (text: string) => void;
  onSave: () => void;
  onUndo: () => void;
  onDone: () => void;
}) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const [focused, setFocused] = useState(false);
  const done = useEffectEvent(onDone);
  useEffect(() => {
    if (focused) return;
    const timer = setTimeout(() => done(), SHOWN_FOR);
    return () => clearTimeout(timer);
  }, [focused]);
  const isWrong = readAmount(bought.text) === undefined;
  return (
    <View pointerEvents="box-none" style={styles.barPlace}>
      <View
        role="status"
        style={[styles.bar, { backgroundColor: colors.surface, borderColor: colors.lineStrong }]}
      >
        <Text style={styles.grow} numberOfLines={2}>
          {t('shopping.boughtOf', { name: bought.name })}
        </Text>
        <View style={styles.boughtField}>
          <Input
            label={t('shopping.amount')}
            hideLabel
            value={bought.text}
            error={isWrong && !focused ? t('shopping.badAmount') : undefined}
            selectTextOnFocus
            returnKeyType="done"
            onFocus={() => setFocused(true)}
            onChangeText={onChange}
            onBlur={() => {
              setFocused(false);
              onSave();
            }}
          />
        </View>
        <Button label={t('common.undo')} onPress={onUndo} />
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
  barPlace: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: space.md,
    alignItems: 'center',
    paddingHorizontal: space.lg,
  },
  bar: {
    width: '100%',
    maxWidth: 520,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    padding: space.sm,
    paddingLeft: space.lg,
    borderWidth: 1,
    borderRadius: radius.sheet,
  },
  boughtField: { width: 116 },
});
