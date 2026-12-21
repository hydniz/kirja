import type { Library } from '@kirja/contracts';
import { router } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { useApp, useUser } from '@/features/session/AppProvider';
import { useHouseholds } from '@/features/household/use-household';
import { space } from '@/theme/tokens';
import { Button, Field, Icon, Input, ListRow, Sheet, Tabs } from '@/ui';
import { ALL_LIBRARIES, ARCHIVE, useLibrary } from './LibraryProvider';
import { isWritable, libraryIcons, useAllLibraries } from './use-libraries';

interface SheetState {
  open: boolean;
  onClose: () => void;
}

/** Chooses which library the list shows. */
export function LibrarySwitcher({ open, onClose }: SheetState) {
  const { t } = useTranslation();
  const { libraries, library, all, archived, isArchive, selectLibrary } = useLibrary();
  const [creating, setCreating] = useState(false);
  const countOf = (id: string) => all.filter((recipe) => recipe.libraryId === id).length;
  const select = (id: string) => {
    selectLibrary(id);
    onClose();
  };
  const go = (path: '/libraries' | '/categories') => {
    onClose();
    router.push(path);
  };
  const own = libraries.filter(isWritable);
  return (
    <>
      <Sheet
        open={open && !creating}
        onClose={onClose}
        title={t('libraries.title')}
        action={<Button kind="quiet" label={t('common.edit')} onPress={() => go('/libraries')} />}
      >
        <ListRow
          icon="grid"
          label={t('libraries.all')}
          value={String(own.reduce((sum, item) => sum + countOf(item.id), 0))}
          selected={library === null && !isArchive}
          onPress={() => select(ALL_LIBRARIES)}
        />
        {libraries.map((item) => (
          <ListRow
            key={item.id}
            icon={libraryIcons[item.kind]}
            label={item.name}
            value={String(countOf(item.id))}
            selected={item.id === library?.id}
            onPress={() => select(item.id)}
          >
            {isWritable(item) ? null : <Icon name="lock" size={16} color="inkMuted" />}
          </ListRow>
        ))}
        {archived.length > 0 ? (
          <ListRow
            icon="archive"
            label={t('libraries.archived')}
            value={String(archived.length)}
            selected={isArchive}
            onPress={() => select(ARCHIVE)}
          />
        ) : null}
        <View style={styles.buttons}>
          <Button
            size="large"
            grow
            icon="plus"
            label={t('libraries.new')}
            onPress={() => setCreating(true)}
          />
          <Button size="large" label={t('categories.title')} onPress={() => go('/categories')} />
        </View>
      </Sheet>
      <LibraryForm
        open={creating}
        library={null}
        onClose={() => setCreating(false)}
        onCreated={(id) => {
          setCreating(false);
          select(id);
        }}
      />
    </>
  );
}

/** Asks where recipes should go. */
export function LibraryPicker({
  title,
  except,
  onPick,
  ...sheet
}: SheetState & { title: string; except?: string; onPick: (library: Library) => void }) {
  const { libraries } = useLibrary();
  return (
    <Sheet {...sheet} title={title}>
      {libraries
        .filter((library) => isWritable(library) && library.id !== except)
        .map((library) => (
          <ListRow
            key={library.id}
            icon={libraryIcons[library.kind]}
            label={library.name}
            onPress={() => onPick(library)}
          />
        ))}
    </Sheet>
  );
}

interface LibraryFormProps extends SheetState {
  /** Null to create one. */
  library: Library | null;
  onCreated?: (id: string) => void;
}

export function LibraryForm({ open, onClose, library, onCreated }: LibraryFormProps) {
  const { t } = useTranslation();
  return (
    <Sheet open={open} onClose={onClose} title={library?.name ?? t('libraries.new')}>
      {open ? <Fields library={library} onClose={onClose} onCreated={onCreated} /> : null}
    </Sheet>
  );
}

const PRIVATE = 'private';

function Fields({ library, onClose, onCreated }: Omit<LibraryFormProps, 'open'>) {
  const { t } = useTranslation();
  const { db } = useApp();
  const user = useUser();
  const households = useHouseholds() ?? [];
  const existing = useAllLibraries() ?? [];
  const [name, setName] = useState(library?.name ?? '');
  const [owner, setOwner] = useState(PRIVATE);

  async function save() {
    if (library) {
      await db.write((tx) => tx.update('libraries', library.id, { name: name.trim() }));
      return onClose();
    }
    const isPrivate = owner === PRIVATE;
    const created = await db.write((tx) =>
      tx.insert('libraries', {
        name: name.trim(),
        description: '',
        sortOrder: Math.max(0, ...existing.map((item) => item.sortOrder)) + 1,
        kind: isPrivate ? 'personal' : 'household',
        ownerUserId: isPrivate ? user.id : null,
        householdId: isPrivate ? null : owner,
        collectionKey: null,
        archivedAt: null,
      }),
    );
    onCreated?.(created.id);
  }

  return (
    <View style={styles.form}>
      <Input
        label={t('common.name')}
        value={name}
        onChangeText={setName}
        autoFocus
        maxLength={120}
      />
      {library ? null : (
        <Field label={t('libraries.visibility')}>
          <Tabs
            label={t('libraries.visibility')}
            value={owner}
            options={[
              { value: PRIVATE, label: t('libraries.private') },
              ...households.map((household) => ({ value: household.id, label: household.name })),
            ]}
            onChange={setOwner}
          />
        </Field>
      )}
      <Button
        size="large"
        kind="primary"
        label={t('common.save')}
        disabled={name.trim() === ''}
        onPress={() => void save()}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  buttons: { flexDirection: 'row', gap: space.sm, paddingTop: space.lg },
  form: { gap: space.lg, paddingTop: space.xs },
});
