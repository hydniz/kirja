import type { AiLimits as Limits, AiUsageOverview } from '@kirja/contracts';
import { formatNumber, parseNumber } from '@kirja/core';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { useAction } from '@/lib/use-action';
import { space } from '@/theme/tokens';
import { Field, Input, Notice, Section, Tabs, Text } from '@/ui';
import type { useAiUsage } from './use-ai-usage';

/** Tokens are entered in millions, nobody wants to count zeros. */
const MILLION = 1_000_000;

interface AiLimitsProps {
  usage: AiUsageOverview;
  change: ReturnType<typeof useAiUsage>['change'];
}

/** How much AI may be used in a month, by each person and by all together. */
export function AiLimits({ usage, change }: AiLimitsProps) {
  const { t } = useTranslation();
  const { run, error } = useAction();
  const { limits, currency, models } = usage;
  const save = (changes: Partial<Limits>) =>
    void run(() => change({ limits: { ...limits, ...changes } }));
  const unit = limits.unit === 'cost' ? currency : t('aiUsage.millionTokens');
  const unpriced = models.filter(({ price, isInUse }) => isInUse && price === null);
  const hasLimit = limits.perPerson !== null || limits.server !== null;
  return (
    <Section title={t('aiUsage.limits')}>
      <View style={styles.form}>
        <Field label={t('aiUsage.limitIn')}>
          <Tabs
            label={t('aiUsage.limitIn')}
            value={limits.unit}
            options={[
              { value: 'cost', label: t('aiUsage.cost') },
              { value: 'tokens', label: t('aiUsage.tokensUnit') },
            ]}
            // Ten euros are not ten million tokens, so the numbers start over.
            onChange={(next) => {
              if (next !== limits.unit) save({ unit: next, perPerson: null, server: null });
            }}
          />
        </Field>
        {(['perPerson', 'server'] as const).map((key) => (
          <LimitInput
            key={`${key} ${limits.unit} ${limits[key]}`}
            label={t(`aiUsage.${key}`, { unit })}
            value={limits[key]}
            factor={limits.unit === 'cost' ? 1 : MILLION}
            onSave={(value) => save({ [key]: value })}
          />
        ))}
        {hasLimit && limits.unit === 'cost' && unpriced.length > 0 ? (
          <Notice
            text={t('aiUsage.limitNeedsPrice', {
              names: unpriced.map(({ model }) => model).join(', '),
            })}
          />
        ) : null}
        <Text variant="small" color="inkMuted">
          {t('aiUsage.limitHint')}
        </Text>
        {error ? (
          <Text color="accent" role="alert">
            {error}
          </Text>
        ) : null}
      </View>
    </Section>
  );
}

function LimitInput({
  label,
  value,
  factor,
  onSave,
}: {
  label: string;
  value: number | null;
  factor: number;
  onSave: (value: number | null) => void;
}) {
  const { t, i18n } = useTranslation();
  const [text, setText] = useState(
    value === null ? '' : formatNumber(value / factor, i18n.language, false),
  );
  const typed = parseNumber(text);
  const isEmpty = text.trim() === '';
  const isWrong = !isEmpty && (typed === null || typed <= 0);
  return (
    <Input
      label={label}
      value={text}
      inputMode="decimal"
      placeholder={t('aiUsage.noLimit')}
      error={isWrong ? t('aiUsage.notANumber') : undefined}
      onChangeText={setText}
      onBlur={() => {
        const next = isEmpty || typed === null ? null : typed * factor;
        if (!isWrong && next !== value) onSave(next);
      }}
    />
  );
}

const styles = StyleSheet.create({ form: { gap: space.lg } });
