import type { Leftover } from '@kirja/core';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { useServerFeatures } from '@/features/ai/features';
import { useTasters } from '@/features/household/use-household';
import { useStartImport } from '@/features/imports/ImportWatcher';
import { useShopper } from '@/features/plan/use-plan';
import { useAmountText } from '@/lib/amount';
import { Button } from '@/ui';

const MAX_LEFTOVERS = 40;

/** Has AI write a recipe for what is there. Nothing where the server has no AI. */
export function NewRecipeButton({
  leftovers,
  tasterIds,
  strong,
}: {
  leftovers: readonly Leftover[];
  tasterIds: readonly string[];
  /** No known recipe fits, so this is the main way on. */
  strong?: boolean;
}) {
  const { t } = useTranslation();
  const features = useServerFeatures();
  const amountText = useAmountText();
  const start = useStartImport();
  const eating = (useTasters(useShopper()?.householdId ?? '') ?? []).filter((taster) =>
    tasterIds.includes(taster.id),
  );
  if (!features?.ai) return null;
  return (
    <View style={styles.row}>
      <Button
        size="large"
        kind={strong ? 'primary' : 'outline'}
        label={t('pantry.newRecipe')}
        onPress={() => {
          const lines = leftovers
            .slice(0, MAX_LEFTOVERS)
            .map((item) =>
              [amountText(item, item.product), item.product.name].filter(Boolean).join(' '),
            );
          start('leftovers', {
            text: lines.join('\n'),
            wishes: {
              dietTags: [...new Set(eating.flatMap((taster) => taster.dietTags))],
              without: [...new Set(eating.flatMap((taster) => taster.avoidIngredients))].slice(
                0,
                MAX_LEFTOVERS,
              ),
              servings: eating.length || 2,
            },
          });
          router.push('/recipe/import?kind=leftovers');
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({ row: { flexDirection: 'row' } });
