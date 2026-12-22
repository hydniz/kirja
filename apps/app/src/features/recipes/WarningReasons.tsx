import type { DietWarning } from '@kirja/core';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { space, type Palette } from '@/theme/tokens';
import { Text } from '@/ui';
import { useIngredientFacts } from './use-recipe';

interface WarningReasonsProps {
  warnings: readonly DietWarning[];
  /** Whose rule it is. Without a person it is what the variant promises. */
  person?: string;
  color?: keyof Palette;
}

/** The rule behind every warning and how Kirja knows that the ingredient breaks it. */
export function WarningReasons({ warnings, person, color = 'inkMuted' }: WarningReasonsProps) {
  const { t } = useTranslation();
  const factsOf = useIngredientFacts();

  const ruleOf = ({ dietTag, excluded }: DietWarning) => {
    const diet = dietTag ? t(`diet.${dietTag}`) : '';
    if (person) {
      return dietTag
        ? t('reason.diet', { diet, name: person })
        : t('reason.avoids', { item: excluded, name: person });
    }
    return dietTag
      ? t('reason.variantDiet', { diet })
      : t('reason.variantWithout', { item: excluded });
  };
  const sourceOf = ({ name, ingredientId, excluded, flags }: DietWarning) => {
    if (excluded) return t('reason.inName', { ingredient: name, item: excluded });
    const { entry } = factsOf({ displayName: name, ingredientId });
    const what = flags.map((flag) => t(`reason.flags.${flag}`)).join(', ');
    const known =
      entry && entry.name !== name
        ? t('reason.catalogAs', { ingredient: name, entry: entry.name, what })
        : t('reason.catalog', { ingredient: name, what });
    const origin = entry?.isBuiltIn
      ? 'reason.builtIn'
      : entry?.origin === 'ai'
        ? 'reason.byAi'
        : 'reason.byHousehold';
    return `${known} ${t(origin)}`;
  };

  const rules = new Map<string, Set<string>>();
  for (const warning of warnings) {
    const rule = ruleOf(warning);
    rules.set(rule, (rules.get(rule) ?? new Set()).add(sourceOf(warning)));
  }
  return (
    <View style={styles.reasons}>
      {[...rules].map(([rule, sources]) => (
        <View key={rule}>
          <Text variant="small" color={color}>
            {rule}
          </Text>
          {[...sources].map((source) => (
            <Text key={source} variant="small" color={color}>
              {source}
            </Text>
          ))}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({ reasons: { gap: space.sm, paddingTop: space.xs } });
