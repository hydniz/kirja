import type { Ingredient } from '@kirja/contracts';
import {
  aisles,
  baseIngredients,
  duplicatePairs,
  joined,
  textLanguage,
  type BaseIngredient,
} from '@kirja/core';
import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';
import { useLive } from '@/data/use-live';
import { AiTag } from '@/features/ai/AiTag';
import { useServerFeatures } from '@/features/ai/features';
import { useActiveHousehold } from '@/features/household/use-household';
import { useApp } from '@/features/session/AppProvider';
import { SettingsPage } from '@/features/settings/SettingsPage';
import { useTheme } from '@/theme/theme';
import { space } from '@/theme/tokens';
import { Spot, Button, Input, Section, Tag, Text, UndoBar, type Undo } from '@/ui';
import { DuplicatesSheet } from './DuplicatesSheet';
import { FindsSheet } from './FindsSheet';
import { IngredientSheet, type CatalogTarget } from './IngredientSheet';
import { loadOwnIngredients, removeIngredient, restoreIngredient } from './store';

const PAGE = 40;

/** Everything Kirja knows about ingredients: own entries to change, built-in ones to look up. */
export function CatalogScreen({ initialSearch }: { initialSearch: string }) {
  const { t, i18n } = useTranslation();
  const { db } = useApp();
  const householdId = useActiveHousehold()?.id ?? '';
  const [search, setSearch] = useState(initialSearch);
  const [shown, setShown] = useState(PAGE);
  const [target, setTarget] = useState<CatalogTarget | null>(null);
  const [finds, setFinds] = useState<string | null>(null);
  const [undo, setUndo] = useState<Undo | null>(null);
  const [comparing, setComparing] = useState(false);
  const features = useServerFeatures();
  const clearUndo = useCallback(() => setUndo(null), []);
  const own = useLive(['ownIngredients', householdId], (orm) =>
    loadOwnIngredients(orm, householdId),
  );
  const language = textLanguage(i18n.language);
  const nameOf = ({ de, en }: { de: string | null; en: string | null }) =>
    (language === 'de' ? (de ?? en) : (en ?? de)) ?? '';
  const words = joined(search);
  const matches = ({ de, en, aliases }: Ingredient['names']) =>
    words === '' ||
    [de, en, ...aliases].some((name) => name !== null && joined(name).includes(words));

  const ownFound = (own ?? [])
    .filter((entry) => matches(entry.names))
    .sort((a, b) => nameOf(a.names).localeCompare(nameOf(b.names)));
  const builtIn = baseIngredients
    .filter(matches)
    .sort((a, b) => nameOf(a).localeCompare(nameOf(b)));

  // Without AI only entries with a name in common can be found, so the button waits for them.
  const canCompare =
    (features?.can.ingredients === true && (own ?? []).length > 0) ||
    duplicatePairs(own ?? []).length > 0;

  function remove(entry: Ingredient) {
    setTarget(null);
    void removeIngredient(db, entry.id);
    setUndo({
      message: t('plan.removed', { title: nameOf(entry.names) }),
      undo: () => void restoreIngredient(db, entry.id),
    });
  }
  return (
    <View style={styles.page}>
      <SettingsPage
        title={t('catalog.title')}
        help={t('catalog.help')}
        actions={
          <Spot name="catalog.own">
            <Button
              kind="primary"
              icon="plus"
              label={t('catalog.add')}
              onPress={() =>
                setTarget({ kind: 'new', name: ownFound.length ? '' : search, from: null })
              }
            />
          </Spot>
        }
      >
        <Input
          label={t('catalog.search')}
          hideLabel
          icon="search"
          value={search}
          onChangeText={(text) => {
            setSearch(text);
            setShown(PAGE);
          }}
          autoCapitalize="none"
          autoCorrect={false}
          inputMode="search"
        />
        <Section title={t('catalog.own')}>
          {ownFound.length === 0 ? (
            <Text color="inkMuted">{t(words ? 'recipes.nothingFound' : 'catalog.noOwn')}</Text>
          ) : (
            <View>
              {ownFound.map((entry) => (
                <Row
                  key={entry.id}
                  name={nameOf(entry.names)}
                  entry={entry}
                  isAi={entry.origin === 'ai' || entry.origin === 'ai_edited'}
                  onPress={() => setTarget({ kind: 'own', entry })}
                />
              ))}
            </View>
          )}
          {canCompare && !words ? (
            <View style={styles.actions}>
              <Button
                label={t('catalog.findDuplicates')}
                aria-haspopup="dialog"
                onPress={() => setComparing(true)}
              />
              <AiTag group="ingredients" />
            </View>
          ) : null}
        </Section>
        <Section title={t('catalog.builtIn')}>
          {builtIn.length === 0 ? <Text color="inkMuted">{t('recipes.nothingFound')}</Text> : null}
          <View>
            {builtIn.slice(0, shown).map((entry) => (
              <Row
                key={entry.key}
                name={nameOf(entry)}
                entry={entry}
                onPress={() => setTarget({ kind: 'builtIn', entry })}
              />
            ))}
          </View>
          {builtIn.length > shown ? (
            <Button
              label={t('catalog.more', { count: builtIn.length - shown })}
              onPress={() => setShown(shown + 2 * PAGE)}
            />
          ) : null}
        </Section>
      </SettingsPage>
      <UndoBar undo={undo} undoLabel={t('common.undo')} onDone={clearUndo} />
      <IngredientSheet
        target={target}
        own={own ?? []}
        nameOf={nameOf}
        onChange={setTarget}
        onRemove={remove}
        onFinds={(name) => {
          setTarget(null);
          setFinds(name);
        }}
      />
      <DuplicatesSheet
        open={comparing}
        own={own ?? []}
        nameOf={nameOf}
        onClose={(merges) => {
          setComparing(false);
          if (merges.length === 0) return;
          setUndo({
            message: t('catalog.merged', { count: merges.length }),
            undo: () =>
              void (async () => {
                for (const takeBack of merges) await takeBack();
              })(),
          });
        }}
      />
      <FindsSheet name={finds} onClose={() => setFinds(null)} />
    </View>
  );
}

function Row({
  name,
  entry,
  isAi,
  onPress,
}: {
  name: string;
  entry: Ingredient | BaseIngredient;
  isAi?: boolean;
  onPress: () => void;
}) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const aisle = aisles.find((known) => known === entry.aisle) ?? 'other';
  const flags = entry.flags.map((flag) => t(`reason.flags.${flag}`));
  return (
    <Pressable
      role="button"
      onPress={onPress}
      style={({ pressed }) => [
        styles.row,
        { borderBottomColor: colors.rowLine },
        pressed && styles.pressed,
      ]}
    >
      <View style={styles.text}>
        <Text>{name}</Text>
        <Text variant="meta" color="inkMuted">
          {[t(`aisles.${aisle}`), ...flags].join(', ')}
        </Text>
      </View>
      {isAi ? <Tag kind="quiet" label={t('origin.ai')} /> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    minHeight: 56,
    paddingVertical: space.sm,
    borderBottomWidth: 1,
  },
  text: { flex: 1 },
  actions: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  pressed: { opacity: 0.6 },
});
