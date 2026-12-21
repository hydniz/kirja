import { dietTags, type DietTag, type RecipeVariant } from '@kirja/contracts';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { useApp } from '@/features/session/AppProvider';
import { space } from '@/theme/tokens';
import { Button, Chip, Confirm, Field, Input, Sheet, Switch } from '@/ui';
import { createVariant, deleteVariant, setDefaultVariant } from './store';
import { useAuthor } from './use-recipe';

interface VariantSheetProps {
  open: boolean;
  onClose: () => void;
  /** Null to branch off `versionId`. */
  variant: RecipeVariant | null;
  versionId: string;
  isDefault: boolean;
  /** Set for recipes of the collection: the variant goes into an own copy. */
  ownCopy?: () => Promise<{ recipeId: string; versionId: string }>;
  /** `recipeId` is set when the variant went into a copy. */
  onCreated?: (created: { recipeId: string | null; variantId: string; versionId: string }) => void;
  onDeleted?: () => void;
}

/** Creates a variant or changes what one promises. */
export function VariantSheet({ open, onClose, variant, ...props }: VariantSheetProps) {
  const { t } = useTranslation();
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={t(variant ? 'recipe.variant' : 'recipe.newVariant')}
    >
      {open ? <VariantForm variant={variant} onClose={onClose} {...props} /> : null}
    </Sheet>
  );
}

function VariantForm({
  onClose,
  variant,
  versionId,
  isDefault,
  ownCopy,
  onCreated,
  onDeleted,
}: Omit<VariantSheetProps, 'open'>) {
  const { t } = useTranslation();
  const { db } = useApp();
  const author = useAuthor();
  const [name, setName] = useState(variant?.name ?? '');
  const [named, setNamed] = useState(variant !== null);
  const [description, setDescription] = useState(variant?.description ?? '');
  const [diets, setDiets] = useState<DietTag[]>(variant?.dietTags ?? []);
  const [without, setWithout] = useState(variant?.excludedIngredients.join(', ') ?? '');
  const [makeDefault, setMakeDefault] = useState(isDefault);
  const [deleting, setDeleting] = useState(false);

  const excluded = without
    .split(',')
    .map((word) => word.trim())
    .filter(Boolean);
  // Most variants are called what they promise, so there is nothing to type.
  const suggested = [
    ...diets.map((tag) => t(`diet.${tag}`)),
    ...excluded.map((word) => t('recipe.without', { name: word })),
  ].join(', ');
  const shownName = named ? name : suggested;

  async function save() {
    const values = {
      name: shownName.trim().slice(0, 120),
      description: description.trim(),
      dietTags: diets,
      excludedIngredients: excluded,
    };
    if (!variant) {
      const copy = ownCopy ? await ownCopy() : null;
      const created = await createVariant(db, author, copy?.versionId ?? versionId, values);
      onClose();
      onCreated?.({ ...created, recipeId: copy?.recipeId ?? null });
      return;
    }
    await db.write((tx) => tx.update('recipeVariants', variant.id, values));
    if (makeDefault && !isDefault) await setDefaultVariant(db, variant);
    onClose();
  }

  return (
    <View style={styles.form}>
      <Field label={t('filter.diet')}>
        <View style={styles.chips}>
          {dietTags.map((tag) => (
            <Chip
              key={tag}
              label={t(`diet.${tag}`)}
              selected={diets.includes(tag)}
              onPress={() =>
                setDiets(diets.includes(tag) ? diets.filter((d) => d !== tag) : [...diets, tag])
              }
            />
          ))}
        </View>
      </Field>
      <Input label={t('recipe.avoid')} value={without} onChangeText={setWithout} maxLength={300} />
      <Input
        label={t('common.name')}
        value={shownName}
        onChangeText={(text) => {
          setNamed(true);
          setName(text);
        }}
        maxLength={120}
      />
      <Input
        label={t('recipe.description')}
        value={description}
        onChangeText={setDescription}
        multiline
        maxLength={1000}
      />
      {variant && !isDefault ? (
        <Switch label={t('recipe.isDefault')} value={makeDefault} onChange={setMakeDefault} />
      ) : null}
      <View style={styles.buttons}>
        {variant && !isDefault ? (
          <Button size="large" label={t('common.delete')} onPress={() => setDeleting(true)} />
        ) : null}
        <Button
          size="large"
          grow
          kind="primary"
          label={t(variant ? 'common.save' : 'common.add')}
          disabled={shownName.trim() === ''}
          onPress={() => void save()}
        />
      </View>
      {variant ? (
        <Confirm
          open={deleting}
          onClose={() => setDeleting(false)}
          title={t('recipe.deleteVariant')}
          text={t('recipe.deleteVariantText')}
          action={t('common.delete')}
          onConfirm={async () => {
            await deleteVariant(db, variant);
            onClose();
            onDeleted?.();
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
