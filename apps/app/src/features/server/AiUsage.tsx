import { AI_TEST, aiTasks, type AiAmount, type AiUsageOverview } from '@kirja/contracts';
import type { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { formatCost, formatTokens } from '@/lib/format';
import { useTheme } from '@/theme/theme';
import { space } from '@/theme/tokens';
import { Section, Text } from '@/ui';
import { MonthSwitch } from './MonthSwitch';

const taskNames = [...aiTasks, AI_TEST] as const;

/** What it cost as far as the prices are known. */
export function costText(
  t: TFunction,
  { cost, isComplete }: Pick<AiAmount, 'cost' | 'isComplete'>,
  currency: string,
): string {
  if (cost === null) return t('aiUsage.noPrice');
  const text = formatCost(cost, currency);
  return isComplete ? text : t('aiUsage.atLeast', { cost: text });
}

interface AiUsageProps {
  usage: AiUsageOverview;
  onMonth: (month: string) => void;
}

/** Where the tokens of a month went: by task, by person and by model. */
export function AiUsage({ usage, onMonth }: AiUsageProps) {
  const { t } = useTranslation();
  const { month, months, total, currency, limits, tasks, people, models } = usage;
  const used = limits.unit === 'cost' ? (total.cost ?? 0) : total.inputTokens + total.outputTokens;
  const inUnit = (value: number) =>
    limits.unit === 'cost' ? formatCost(value, currency) : formatTokens(value);
  const isCurrent = month === months[0];
  return (
    <>
      <MonthSwitch month={month} months={months} onMonth={onMonth} />
      {total.requests === 0 ? (
        <Text color="inkMuted">{t('aiUsage.nothing')}</Text>
      ) : (
        <>
          <View style={styles.total}>
            <Text variant="title">{costText(t, total, currency)}</Text>
            <Text color="inkMuted">{tokensText(t, total)}</Text>
            {isCurrent && limits.server !== null ? (
              <Text color={used >= limits.server ? 'danger' : 'inkMuted'}>
                {t('aiUsage.ofLimit', { used: inUnit(used), limit: inUnit(limits.server) })}
              </Text>
            ) : null}
            {total.estimated > 0 ? (
              <Text variant="small" color="inkMuted">
                {t('aiUsage.estimated', { count: total.estimated })}
              </Text>
            ) : null}
          </View>
          <Section title={t('aiUsage.byTask')}>
            <View>
              {tasks.map((entry) => {
                const known = taskNames.find((task) => task === entry.task);
                return (
                  <Amount
                    key={entry.task}
                    name={known ? t(`aiUsage.tasks.${known}`) : entry.task}
                    amount={entry}
                    currency={currency}
                  />
                );
              })}
            </View>
          </Section>
          <Section title={t('aiUsage.byPerson')}>
            <View>
              {people.map((entry) => (
                <Amount
                  key={entry.userId ?? ''}
                  name={entry.userId === null ? t('aiUsage.deleted') : entry.name}
                  amount={entry}
                  currency={currency}
                />
              ))}
            </View>
          </Section>
          <Section title={t('aiUsage.byModel')}>
            <View>
              {models
                .filter(({ requests }) => requests > 0)
                .map((entry) => (
                  <Amount key={entry.model} name={entry.model} amount={entry} currency={currency} />
                ))}
            </View>
          </Section>
        </>
      )}
    </>
  );
}

const tokensText = (t: TFunction, amount: AiAmount) =>
  t('aiUsage.tokens', {
    count: amount.requests,
    input: formatTokens(amount.inputTokens),
    output: formatTokens(amount.outputTokens),
  });

function Amount({ name, amount, currency }: { name: string; amount: AiAmount; currency: string }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  return (
    <View style={[styles.row, { borderBottomColor: colors.rowLine }]}>
      <View style={styles.name}>
        <Text>{name}</Text>
        <Text variant="small" color="inkMuted">
          {tokensText(t, amount)}
        </Text>
      </View>
      <Text color={amount.cost === null ? 'inkMuted' : 'ink'}>{costText(t, amount, currency)}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  total: { gap: space.xs },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    minHeight: 56,
    paddingVertical: space.sm,
    borderBottomWidth: 1,
  },
  name: { flex: 1, gap: 2 },
});
