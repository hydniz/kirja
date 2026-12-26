import type { AiPrice, AiUsageOverview } from '@kirja/contracts';
import { parseNumber } from '@kirja/core';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { CurrencyField } from '@/features/totals/CurrencyField';
import { useAction } from '@/lib/use-action';
import { space } from '@/theme/tokens';
import { Button, Input, Section, Text } from '@/ui';
import type { useAiUsage } from './use-ai-usage';

interface AiPricesProps {
  usage: AiUsageOverview;
  change: ReturnType<typeof useAiUsage>['change'];
}
type Typed = Record<string, { input: string; output: string }>;

/** What the provider asks for a million tokens. Kirja cannot look that up. */
export function AiPrices({ usage, change }: AiPricesProps) {
  const { t, i18n } = useTranslation();
  const { run, busy, error } = useAction();
  const [currency, setCurrency] = useState(usage.currency);
  const [typed, setTyped] = useState<Typed>({});
  const asText = (value: number | undefined) =>
    value === undefined
      ? ''
      : new Intl.NumberFormat(i18n.language, {
          maximumFractionDigits: 4,
          useGrouping: false,
        }).format(value);
  const rows = usage.models.map(({ model, price }) => ({
    model,
    text: typed[model] ?? { input: asText(price?.input), output: asText(price?.output) },
  }));
  /** Both numbers, nothing, or undefined when one is missing or wrong. */
  const read = ({ input, output }: Typed[string]): AiPrice | null | undefined => {
    if (input.trim() === '' && output.trim() === '') return null;
    const price = { input: parseNumber(input), output: parseNumber(output) };
    return price.input === null || price.output === null || price.input < 0 || price.output < 0
      ? undefined
      : { input: price.input, output: price.output };
  };
  const prices = rows.map(({ model, text }) => ({ model, price: read(text) }));
  const isWrong = prices.some(({ price }) => price === undefined);
  const isChanged = currency !== usage.currency || Object.keys(typed).length > 0;
  return (
    <Section title={t('aiUsage.prices')}>
      <View style={styles.form}>
        <Text>{t('aiUsage.pricesHint')}</Text>
        <CurrencyField value={currency} onChange={setCurrency} />
        {rows.map(({ model, text }) => (
          <View key={model} role="group" aria-label={model} style={styles.model}>
            <Text variant="bodyBold">{model}</Text>
            <View style={styles.pair}>
              {(['input', 'output'] as const).map((side) => (
                <View key={side} style={styles.side}>
                  <Input
                    label={t(`aiUsage.${side}`)}
                    inputMode="decimal"
                    value={text[side]}
                    onChangeText={(value) =>
                      setTyped({ ...typed, [model]: { ...text, [side]: value } })
                    }
                  />
                </View>
              ))}
            </View>
          </View>
        ))}
        {isWrong ? (
          <Text color="accent" role="alert">
            {t('aiUsage.bothPrices')}
          </Text>
        ) : null}
        {error ? (
          <Text color="accent" role="alert">
            {error}
          </Text>
        ) : null}
        {isChanged ? (
          <Button
            size="large"
            kind="primary"
            label={t('common.save')}
            busy={busy}
            disabled={isWrong}
            onPress={() =>
              void run(async () => {
                const models = prices.flatMap(({ model, price }) =>
                  price ? [[model, price] as const] : [],
                );
                await change({ prices: { currency, models: Object.fromEntries(models) } });
                setTyped({});
              })
            }
          />
        ) : null}
      </View>
    </Section>
  );
}

const styles = StyleSheet.create({
  form: { gap: space.lg },
  model: { gap: space.sm },
  pair: { flexDirection: 'row', gap: space.md },
  side: { flex: 1 },
});
