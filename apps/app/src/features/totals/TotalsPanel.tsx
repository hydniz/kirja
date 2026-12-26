import type { RecipeContent } from '@kirja/core';
import { formatNumber, ingredientLines, totalsOf } from '@kirja/core';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { FindsSheet } from '@/features/catalog/FindsSheet';
import { useCatalog } from '@/features/plan/use-plan';
import { formatDateOnly, formatMoney } from '@/lib/format';
import { space } from '@/theme/tokens';
import { Button, ListRow, Section, Sheet, Text } from '@/ui';
import { useMoney } from './use-money';

interface TotalsPanelProps {
  content: RecipeContent;
  factor: number;
}

/** What the shown amount of a recipe costs and how much energy it has, as far as that is known. */
export function TotalsPanel({ content, factor }: TotalsPanelProps) {
  const { t, i18n } = useTranslation();
  const catalog = useCatalog();
  const rates = useMoney();
  const [filling, setFilling] = useState(false);
  const [name, setName] = useState<string | null>(null);
  if (!catalog) return null;
  const { price, energy } = totalsOf(ingredientLines(content), factor, catalog, content, rates);
  if (price.counted + price.missing.length === 0) return null;

  const servings = content.servings * factor;
  const isPiece = Boolean(content.yieldText);
  const gaps = [...new Set([...price.missing, ...energy.missing])];
  const hasPrice = price.counted > 0 && price.currency !== null;
  const hasEnergy = energy.counted > 0;
  const money = (value: number) => {
    const text = formatMoney(value, price.currency!);
    return price.missing.length > 0 ? t('totals.atLeast', { price: text }) : text;
  };
  const kcal = formatNumber(Math.round(energy.value / servings), i18n.language, false);
  const cells = [
    ...(hasPrice
      ? [
          [money(price.value / servings), t(isPiece ? 'totals.perPiece' : 'totals.perServing')],
          [money(price.value), t('totals.whole')],
        ]
      : []),
    ...(hasEnergy
      ? [
          [
            energy.missing.length > 0 ? t('totals.atLeast', { price: kcal }) : kcal,
            t(isPiece ? 'totals.kcalPiece' : 'totals.kcalServing'),
          ],
        ]
      : []),
  ];
  return (
    <Section
      title={t('totals.title')}
      action={
        gaps.length > 0 ? (
          <Button label={t('totals.fill')} onPress={() => setFilling(true)} />
        ) : undefined
      }
    >
      {cells.length > 0 ? (
        <View style={styles.cells}>
          {cells.map(([value, label]) => (
            <View key={label} style={styles.cell}>
              <Text variant="bodyBold">{value}</Text>
              <Text variant="small" color="inkMuted">
                {label}
              </Text>
            </View>
          ))}
        </View>
      ) : null}
      {hasPrice && price.isConverted && rates.day ? (
        <Text variant="small" color="inkMuted">
          {t('totals.converted', { day: formatDateOnly(rates.day) })}
        </Text>
      ) : null}
      {hasPrice && price.missing.length > 0 ? (
        <Text variant="small" color="inkMuted">
          {t('totals.noPrice', { names: price.missing.join(', ') })}
        </Text>
      ) : null}
      {hasEnergy && energy.missing.length > 0 ? (
        <Text variant="small" color="inkMuted">
          {t('totals.noKcal', { names: energy.missing.join(', ') })}
        </Text>
      ) : null}
      {energy.isEstimate ? (
        <Text variant="small" color="inkMuted">
          {t('totals.estimated')}
        </Text>
      ) : null}
      <Sheet
        open={filling && name === null}
        onClose={() => setFilling(false)}
        title={t('totals.missing')}
      >
        {gaps.map((gap) => (
          <ListRow
            key={gap}
            label={gap}
            value={[
              price.missing.includes(gap) ? t('totals.price') : null,
              energy.missing.includes(gap) ? t('totals.kcal') : null,
            ]
              .filter(Boolean)
              .join(', ')}
            onPress={() => setName(gap)}
          />
        ))}
      </Sheet>
      <FindsSheet name={name} onClose={() => setName(null)} />
    </Section>
  );
}

const styles = StyleSheet.create({
  cells: { flexDirection: 'row', flexWrap: 'wrap', gap: space.xl },
  cell: { minWidth: 88 },
});
