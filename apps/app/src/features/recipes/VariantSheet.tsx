import { dietTags, type DietTag, type RecipeVariant, type Taster } from '@kirja/contracts';
import type { RecipeContent } from '@kirja/core';
import { router } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { useServerFeatures } from '@/features/ai/features';
import { useStartRecipeTask } from '@/features/ai/start-recipe-task';
import { aiErrorKey } from '@/features/ai/error-codes';
import { useActiveHousehold, useTasters } from '@/features/household/use-household';
import { useApp } from '@/features/session/AppProvider';
import { space } from '@/theme/tokens';
import { Button, Chip, Confirm, Field, Input, Sheet, Switch, Text } from '@/ui';
import { createVariant, deleteVariant, setDefaultVariant } from './store';
import { useAuthor } from './use-recipe';

const presetKeys = ['lowerFat', 'kids'] as const;
type Preset = (typeof presetKeys)[number];
/** Sent to the model in English, like the rest of its instructions. */
const presetWishes: Record<Preset, string> = {
  lowerFat: 'Clearly less fat',
  kids: 'Suitable for young children: mild, no alcohol, easy to eat',
};

interface VariantSheetProps {
  open: boolean;
  onClose: () => void;
  /** Null to branch off `versionId`. */
  variant: RecipeVariant | null;
  versionId: string;
  isDefault: boolean;
  /** Set for recipes of the collection: the variant goes into an own copy. */
  ownCopy?: () => Promise<{ recipeId: string; versionId: string }>;
  /** The content of `versionId` as it is shown, which AI adapts. */
  content: RecipeContent;
  /** The recipe of `versionId`. */
  recipeId: string;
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
  content,
  recipeId,
}: Omit<VariantSheetProps, 'open'>) {
  const { t } = useTranslation();
  const { db } = useApp();
  const features = useServerFeatures();
  const start = useStartRecipeTask();
  const household = useActiveHousehold();
  const tasters = useTasters(household?.id ?? '') ?? [];
  const [wish, setWish] = useState('');
  const [presets, setPresets] = useState<Preset[]>([]);
  const [problem, setProblem] = useState<string | null>(null);
  const [asking, setAsking] = useState(false);
  const canAsk = !variant && (features?.aiVariants ?? false);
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

  /** AI writes the changes, the person checks them before anything is saved. */
  async function ask() {
    setAsking(true);
    setProblem(null);
    try {
      const copy = ownCopy ? await ownCopy() : null;
      const code = await start.variant(
        { recipeId: copy?.recipeId ?? recipeId, versionId: copy?.versionId ?? versionId, content },
        {
          dietTags: diets,
          without: excluded,
          wish: [...presets.map((preset) => presetWishes[preset]), wish.trim()]
            .filter(Boolean)
            .join('. ')
            .slice(0, 500),
        },
      );
      if (code) return setProblem(code);
      onClose();
      if (copy) router.replace(`/recipe/${copy.recipeId}`);
    } finally {
      setAsking(false);
    }
  }

  /** Takes over what a taster cannot or will not eat. */
  function addTaster(taster: Taster) {
    setDiets((now) => [...new Set([...now, ...taster.dietTags])]);
    const words = new Set([...excluded, ...taster.avoidIngredients]);
    setWithout([...words].join(', '));
  }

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
      {canAsk &&
      tasters.some((taster) => taster.dietTags.length + taster.avoidIngredients.length > 0) ? (
        <Field label={t('filter.fitsFor')}>
          <View style={styles.chips}>
            {tasters
              .filter((taster) => taster.dietTags.length + taster.avoidIngredients.length > 0)
              .map((taster) => (
                <Chip
                  key={taster.id}
                  label={taster.name}
                  selected={false}
                  onPress={() => addTaster(taster)}
                />
              ))}
          </View>
        </Field>
      ) : null}
      {canAsk ? (
        <Field label={t('ai.more')}>
          <View style={styles.chips}>
            {presetKeys.map((preset) => (
              <Chip
                key={preset}
                label={t(`ai.presets.${preset}`)}
                selected={presets.includes(preset)}
                onPress={() =>
                  setPresets(
                    presets.includes(preset)
                      ? presets.filter((other) => other !== preset)
                      : [...presets, preset],
                  )
                }
              />
            ))}
          </View>
        </Field>
      ) : null}
      {canAsk ? (
        <Input
          label={t('ai.wish')}
          need="optional"
          value={wish}
          onChangeText={setWish}
          maxLength={500}
        />
      ) : null}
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
      {problem ? (
        <Text role="alert" color="accent">
          {t(aiErrorKey(problem))}
        </Text>
      ) : null}
      {canAsk ? (
        <Button
          size="large"
          label={t('ai.adapt')}
          disabled={
            asking ||
            (diets.length === 0 && excluded.length === 0 && presets.length === 0 && !wish.trim())
          }
          onPress={() => void ask()}
        />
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
