import { router } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { useShopper } from '@/features/plan/use-plan';
import { useApp } from '@/features/session/AppProvider';
import { useChangeSettings, useSettings } from '@/features/settings/use-settings';
import { space } from '@/theme/tokens';
import { Button, Confirm, Field, IconButton, Input, ListRow, Sheet, Switch } from '@/ui';
import { chooseStore, createList, deleteList } from './store';
import type { Shopping } from './use-shopping';

interface ListsSheetProps {
  open: boolean;
  onClose: () => void;
  shopping: Shopping | undefined;
  /** Shows the open items as a text or a picture. */
  onSend: () => void;
  /** Null for the main list. */
  onChoose: (listId: string | null) => void;
}

/** Which list is shown, in which order, and what happens with purchases. */
export function ListsSheet({ open, onClose, shopping, onSend, onChoose }: ListsSheetProps) {
  const { t } = useTranslation();
  const { db } = useApp();
  const shopper = useShopper();
  const settings = useSettings();
  const change = useChangeSettings();
  const [name, setName] = useState('');
  const [deleting, setDeleting] = useState(false);
  if (!shopping || !shopper) return null;
  const { list, lists, stores } = shopping;
  const others = lists.filter((item) => !item.isMain);
  const listId = list?.id ?? null;
  const isMain = !list || list.isMain;

  async function create() {
    if (!shopper || name.trim() === '') return;
    const { id } = await createList(db, shopper.householdId, name.trim());
    setName('');
    onChoose(id);
    onClose();
  }
  const editStore = (id?: string) => {
    onClose();
    router.push({
      pathname: '/shopping/store',
      params: { ...(id ? { id } : {}), ...(listId ? { list: listId } : {}) },
    });
  };
  return (
    <>
      <Sheet open={open} onClose={onClose} title={t('shopping.lists')}>
        <View style={styles.form}>
          <View>
            <ListRow
              icon="shopping"
              label={t('shopping.list')}
              selected={isMain}
              onPress={() => {
                onChoose(null);
                onClose();
              }}
            />
            {others.map((item) => (
              <ListRow
                key={item.id}
                icon="shopping"
                label={item.name}
                selected={item.id === listId}
                onPress={() => {
                  onChoose(item.id);
                  onClose();
                }}
              />
            ))}
          </View>
          <View style={styles.row}>
            <View style={styles.grow}>
              <Input
                label={t('shopping.newList')}
                hideLabel
                icon="plus"
                value={name}
                onChangeText={setName}
                onSubmitEditing={() => void create()}
                maxLength={120}
              />
            </View>
            <Button
              label={t('common.add')}
              disabled={name.trim() === ''}
              onPress={() => void create()}
            />
          </View>
          {shopping.groups.length > 0 ? (
            <ListRow icon="share" label={t('shopping.send')} onPress={onSend} />
          ) : null}
          <Field label={t('shopping.store')}>
            <View>
              <ListRow
                label={t('shopping.anyStore')}
                selected={!stores.some((store) => store.id === list?.storeId)}
                onPress={() => void chooseStore(db, shopper.householdId, listId, null)}
              />
              {stores.map((store) => (
                <View key={store.id} style={styles.row}>
                  <View style={styles.grow}>
                    <ListRow
                      label={store.name}
                      selected={store.id === list?.storeId}
                      onPress={() => void chooseStore(db, shopper.householdId, listId, store.id)}
                    />
                  </View>
                  <IconButton
                    kind="quiet"
                    icon="edit"
                    label={`${t('common.edit')} ${store.name}`}
                    caption={t('common.edit')}
                    onPress={() => editStore(store.id)}
                  />
                </View>
              ))}
              <ListRow icon="plus" label={t('shopping.newStore')} onPress={() => editStore()} />
            </View>
          </Field>
          <Switch
            label={t('shopping.toPantry')}
            value={settings?.purchasesToPantry ?? true}
            onChange={(purchasesToPantry) => void change({ purchasesToPantry })}
          />
          {isMain ? null : (
            <Button
              icon="trash"
              label={t('shopping.deleteList')}
              onPress={() => {
                onClose();
                setDeleting(true);
              }}
            />
          )}
        </View>
      </Sheet>
      <Confirm
        open={deleting}
        onClose={() => setDeleting(false)}
        title={t('shopping.deleteList')}
        text={t('shopping.deleteListText')}
        action={t('common.delete')}
        onConfirm={async () => {
          if (list && !list.isMain) await deleteList(db, list.id);
          onChoose(null);
          setDeleting(false);
        }}
      />
    </>
  );
}

const styles = StyleSheet.create({
  form: { gap: space.lg, paddingTop: space.xs },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  grow: { flex: 1 },
});
