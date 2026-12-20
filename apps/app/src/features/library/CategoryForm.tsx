import type { Category } from '@kirja/contracts';
import { facets, normalize, type Facet } from '@kirja/core';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { useActiveHousehold } from '@/features/household/use-household';
import { useApp } from '@/features/session/AppProvider';
import { space } from '@/theme/tokens';
import { Button, Chip, Confirm, Field, Input, Sheet } from '@/ui';
import { useCategories } from './use-libraries';

interface CategoryFormProps {
  open: boolean;
  onClose: () => void;
  /** Null to create one. */
  category: Category | null;
  initialName?: string;
  onCreated?: (id: string) => void;
}

/** A category of the household. */
export function CategoryForm({ open, onClose, category, ...props }: CategoryFormProps) {
  const { t } = useTranslation();
  return (
    <Sheet open={open} onClose={onClose} title={t(category ? 'categories.add' : 'categories.new')}>
      {open ? <Fields category={category} onClose={onClose} {...props} /> : null}
    </Sheet>
  );
}

function Fields({
  category,
  initialName = '',
  onClose,
  onCreated,
}: Omit<CategoryFormProps, 'open'>) {
  const { t, i18n } = useTranslation();
  const { db } = useApp();
  const household = useActiveHousehold();
  const known = useCategories();
  const [de, setDe] = useState(category?.names.de ?? (i18n.language === 'de' ? initialName : ''));
  const [en, setEn] = useState(category?.names.en ?? (i18n.language === 'en' ? initialName : ''));
  const [facet, setFacet] = useState<Facet>(category?.facet ?? 'custom');
  const [deleting, setDeleting] = useState(false);
  // One name is enough, it is then used in both languages.
  const names = { de: de.trim() || en.trim(), en: en.trim() || de.trim() };
  const german = (
    <Input key="de" label={t('categories.nameDe')} value={de} onChangeText={setDe} maxLength={60} />
  );
  const english = (
    <Input key="en" label={t('categories.nameEn')} value={en} onChangeText={setEn} maxLength={60} />
  );

  async function save() {
    if (category) {
      await db.write((tx) => tx.update('categories', category.id, { names, facet }));
      return onClose();
    }
    const last = Math.max(0, ...(known?.all ?? []).map((item) => item.sortOrder));
    const created = await db.write((tx) =>
      tx.insert('categories', {
        facet,
        key: normalize(names.en).replaceAll(' ', '-').slice(0, 80) || 'custom',
        names,
        householdId: household!.id,
        sortOrder: last + 1,
        archivedAt: null,
      }),
    );
    onClose();
    onCreated?.(created.id);
  }

  return (
    <View style={styles.form}>
      {i18n.language === 'de' ? [german, english] : [english, german]}
      <Field label={t('categories.facet')}>
        <View style={styles.chips}>
          {facets.map((value) => (
            <Chip
              key={value}
              single
              label={t(`facet.${value}`)}
              selected={facet === value}
              onPress={() => setFacet(value)}
            />
          ))}
        </View>
      </Field>
      <View style={styles.buttons}>
        {category ? (
          <Button size="large" label={t('common.delete')} onPress={() => setDeleting(true)} />
        ) : null}
        <Button
          size="large"
          grow
          kind="primary"
          label={t('common.save')}
          disabled={names.de === '' || !household}
          onPress={() => void save()}
        />
      </View>
      {category ? (
        <Confirm
          open={deleting}
          onClose={() => setDeleting(false)}
          title={names[i18n.language === 'de' ? 'de' : 'en']}
          text={t('categories.deleteText')}
          action={t('common.delete')}
          onConfirm={async () => {
            await db.write((tx) => tx.remove('categories', category.id));
            onClose();
          }}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  form: { gap: space.lg, paddingTop: space.xs },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  buttons: { flexDirection: 'row', gap: space.md },
});
