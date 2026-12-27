import type { IngredientGroup, IngredientLine } from '@kirja/contracts';
import { formatAmount, scaleAmount, type UnitSystem } from '@kirja/core';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';
import { useTheme } from '@/theme/theme';
import { space } from '@/theme/tokens';
import { CheckBox, IconButton, Text } from '@/ui';
import type { IngredientFacts } from './use-recipe';

export interface AmountOptions {
  factor: number;
  system: UnitSystem;
  language: string;
  factsOf: (line: IngredientLine) => IngredientFacts;
}

/** The amount of a line as shown, and the unrounded one when that differs noticeably. */
export function amountOf(line: IngredientLine, options: AmountOptions) {
  if (line.quantity === null) return { text: '', exact: null };
  const { factor, system, language, factsOf } = options;
  const scaled = scaleAmount(
    { quantity: line.quantity, unit: line.unit },
    { factor, system, ...factsOf(line) },
  );
  return {
    text: formatAmount(scaled, language),
    exact:
      scaled.exact === null
        ? null
        : formatAmount({ quantity: scaled.exact, unit: scaled.unit }, language),
  };
}

interface IngredientListProps extends AmountOptions {
  groups: readonly IngredientGroup[];
  checked: ReadonlySet<string>;
  onToggle: (lineId: string) => void;
  /** Shows that the rows can be checked off. */
  hasBoxes?: boolean;
  /** Cook mode: change, swap or skip an ingredient. */
  onAdjust?: (line: IngredientLine) => void;
  /** Recipe page: a tap on an amount scales the recipe by it. */
  onAmount?: (line: IngredientLine) => void;
}

export function IngredientList({
  groups,
  checked,
  onToggle,
  hasBoxes,
  onAdjust,
  onAmount,
  ...options
}: IngredientListProps) {
  return (
    <View style={styles.groups}>
      {groups.map((group, index) => (
        <View key={index}>
          {group.name ? (
            <Text
              variant="meta"
              color="inkMuted"
              role="heading"
              aria-level={3}
              style={styles.group}
            >
              {group.name}
            </Text>
          ) : null}
          {group.items.map((line) => (
            <Row
              key={line.id}
              line={line}
              options={options}
              hasBox={hasBoxes}
              isChecked={checked.has(line.id)}
              onToggle={() => onToggle(line.id)}
              onAdjust={onAdjust && (() => onAdjust(line))}
              onAmount={onAmount && (() => onAmount(line))}
            />
          ))}
        </View>
      ))}
    </View>
  );
}

function Row({
  line,
  options,
  isChecked,
  hasBox,
  onToggle,
  onAdjust,
  onAmount,
}: {
  line: IngredientLine;
  options: AmountOptions;
  isChecked: boolean;
  hasBox?: boolean;
  onToggle: () => void;
  onAdjust?: () => void;
  onAmount?: () => void;
}) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const [showExact, setShowExact] = useState(false);
  const { text, exact } = amountOf(line, options);
  const color = isChecked ? 'inkMuted' : 'ink';
  const struck = isChecked && styles.checked;
  const details = [line.preparation, line.note].filter(Boolean).join(', ');
  const name = [text, line.displayName, details].filter(Boolean).join(' ');
  return (
    <Pressable
      role="checkbox"
      aria-label={name}
      aria-checked={isChecked}
      onPress={onToggle}
      style={[styles.row, { borderBottomColor: colors.rowLine }]}
    >
      {hasBox ? <CheckBox isChecked={isChecked} /> : null}
      <View style={styles.amount}>
        {onAmount && text ? (
          <Pressable
            role="button"
            aria-label={t('recipe.changeAmount', { name: line.displayName })}
            aria-haspopup="dialog"
            onPress={onAmount}
            style={styles.change}
          >
            <Text variant="bodyBold" color={color} style={struck}>
              {text}
            </Text>
          </Pressable>
        ) : (
          <Text
            variant="bodyBold"
            color={color}
            onPress={exact ? () => setShowExact(!showExact) : undefined}
            style={struck}
          >
            {text}
          </Text>
        )}
        {showExact && exact ? (
          <Text variant="meta" color="inkMuted">
            {t('recipe.exactly', { amount: exact })}
          </Text>
        ) : null}
      </View>
      <View style={styles.name}>
        <Text color={color} style={struck}>
          {line.displayName}
          {details ? <Text color="inkMuted">{`, ${details}`}</Text> : null}
        </Text>
        {line.optional ? (
          <Text variant="meta" color="inkMuted">
            {t('recipe.optional')}
          </Text>
        ) : null}
      </View>
      {onAdjust ? (
        <View style={styles.adjust}>
          <IconButton
            icon="edit"
            kind="quiet"
            label={t('cook.adjust', { name: line.displayName })}
            caption={t('common.change')}
            onPress={onAdjust}
          />
        </View>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  groups: { gap: space.lg },
  group: { paddingBottom: space.xs },
  row: {
    flexDirection: 'row',
    gap: space.md,
    minHeight: 40,
    paddingVertical: 8,
    borderBottomWidth: 1,
  },
  amount: { width: 92 },
  name: { flex: 1 },
  // The whole row can be tapped, not only the letters.
  change: { marginVertical: -8, paddingVertical: 8, alignItems: 'flex-start' },
  // The button is as high as a row, the padding would push it below the first line.
  adjust: { marginVertical: -8 },
  checked: { textDecorationLine: 'line-through' },
});
