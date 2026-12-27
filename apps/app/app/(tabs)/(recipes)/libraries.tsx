import type { Library } from '@kirja/contracts';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { LibraryForm } from '@/features/library/LibrarySheets';
import { useLibrary } from '@/features/library/LibraryProvider';
import { isWritable, libraryIcons, useAllLibraries } from '@/features/library/use-libraries';
import { useHouseholds } from '@/features/household/use-household';
import { useApp } from '@/features/session/AppProvider';
import { useChangeSettings, useSettings } from '@/features/settings/use-settings';
import { platform } from '@/lib/platform';
import { useTheme } from '@/theme/theme';
import { space } from '@/theme/tokens';
import {
  BackButton,
  Button,
  Icon,
  IconButton,
  ListRow,
  moveItem,
  Screen,
  Section,
  Sheet,
  SortableList,
  Switch,
  Tag,
  Text,
} from '@/ui';

export default function LibrariesScreen() {
  const { t } = useTranslation();
  const { db } = useApp();
  const settings = useSettings();
  const changeSettings = useChangeSettings();
  const { libraries, selectLibrary } = useLibrary();
  const archived = useAllLibraries()?.filter((library) => library.archivedAt !== null) ?? [];
  const [menu, setMenu] = useState<Library | null>(null);
  const [editing, setEditing] = useState<Library | null | undefined>();
  const archive = (library: Library, archivedAt: number | null) =>
    db.write((tx) => tx.update('libraries', library.id, { archivedAt }));
  const households = useHouseholds() ?? [];

  const order = (group: readonly Library[]) =>
    void db.write(async (tx) => {
      for (const [sortOrder, library] of group.entries()) {
        if (library.sortOrder !== sortOrder)
          await tx.update('libraries', library.id, { sortOrder });
      }
    });
  const groups = [
    { title: t('libraries.private'), items: libraries.filter(({ kind }) => kind === 'personal') },
    ...households.map((household) => ({
      title: household.name,
      items: libraries.filter(({ householdId }) => householdId === household.id),
    })),
  ].filter(({ items }) => items.length > 0);
  const collections = libraries.filter((library) => !isWritable(library));
  // A household always needs a place for recipes, the same is true for a person.
  const isLast = (library: Library) =>
    libraries.filter(({ kind, householdId }) =>
      library.kind === 'personal' ? kind === 'personal' : householdId === library.householdId,
    ).length < 2;
  return (
    <Screen
      title={t('libraries.manage')}
      before={<BackButton />}
      actions={
        <Button
          kind="primary"
          icon="plus"
          label={t('recipes.new')}
          onPress={() => setEditing(null)}
        />
      }
    >
      {groups.map(({ title, items }) => (
        <Section key={title} title={title}>
          <SortableList
            items={items}
            keyOf={(library) => library.id}
            onMove={(from, to) => order(moveItem(items, from, to))}
            renderItem={(library, handle) => (
              <Row library={library} isDefault={library.id === settings?.defaultLibraryId}>
                <IconButton
                  kind="quiet"
                  icon="more"
                  label={`${t('common.more')}, ${library.name}`}
                  caption={t('common.more')}
                  onPress={() => setMenu(library)}
                />
                {handle}
              </Row>
            )}
          />
        </Section>
      ))}
      {collections.length > 0 ? (
        <Section title={t('libraries.collection')}>
          {collections.map((library) => (
            <Row key={library.id} library={library} isDefault={false}>
              <Icon name="lock" size={16} color="inkMuted" />
            </Row>
          ))}
          <Switch
            label={t('libraries.inAll')}
            value={settings?.showCollectionInAll ?? false}
            onChange={(showCollectionInAll) => void changeSettings({ showCollectionInAll })}
          />
        </Section>
      ) : null}
      {archived.length > 0 ? (
        <Section title={t('libraries.archived')}>
          <View>
            {archived.map((library) => (
              <ListRow key={library.id} icon={libraryIcons[library.kind]} label={library.name}>
                <Button
                  label={t('libraries.restore')}
                  onPress={() => void archive(library, null)}
                />
              </ListRow>
            ))}
          </View>
        </Section>
      ) : null}

      <Sheet open={menu !== null} onClose={() => setMenu(null)} title={menu?.name ?? ''}>
        {menu ? (
          <>
            <ListRow
              icon="edit"
              label={t('libraries.rename')}
              onPress={() => {
                setEditing(menu);
                setMenu(null);
              }}
            />
            {menu.id === settings?.defaultLibraryId ? null : (
              <ListRow
                icon="check"
                label={t('libraries.makeStandard')}
                onPress={() => {
                  void changeSettings({ defaultLibraryId: menu.id });
                  setMenu(null);
                }}
              />
            )}
            {isLast(menu) || menu.id === settings?.defaultLibraryId ? null : (
              <ListRow
                icon="document"
                label={t('libraries.archive')}
                onPress={() => {
                  void archive(menu, platform.now());
                  setMenu(null);
                }}
              />
            )}
          </>
        ) : null}
      </Sheet>
      <LibraryForm
        open={editing !== undefined}
        library={editing ?? null}
        onClose={() => setEditing(undefined)}
        onCreated={(id) => {
          selectLibrary(id);
          setEditing(undefined);
        }}
      />
    </Screen>
  );
}

function Row({
  library,
  isDefault,
  children,
}: {
  library: Library;
  isDefault: boolean;
  children: React.ReactNode;
}) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  return (
    <View style={[styles.row, { borderBottomColor: colors.rowLine }]}>
      <Icon name={libraryIcons[library.kind]} color="inkMuted" />
      <View style={styles.name}>
        <Text>{library.name}</Text>
        {isDefault ? <Tag kind="quiet" label={t('libraries.standard')} /> : null}
      </View>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    minHeight: 56,
    borderBottomWidth: 1,
  },
  name: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: space.md, paddingLeft: 6 },
});
