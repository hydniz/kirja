import type { IngredientLine } from '@kirja/contracts';
import { convert, factorFor, parseAmount } from '@kirja/core';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { space } from '@/theme/tokens';
import { Button, Input, Sheet, Text } from '@/ui';
import { amountOf, type AmountOptions } from './IngredientList';

/** As much as the servings can be raised to. */
const MOST = 999;

interface AmountSheetProps {
  line: IngredientLine | null;
  options: AmountOptions;
  onClose: () => void;
  /** What the whole recipe has to be multiplied with. */
  onChange: (factor: number) => void;
}

/** "I only have 300 g of flour": the amount of one ingredient decides about all others. */
export function AmountSheet({ line, onClose, ...props }: AmountSheetProps) {
  return (
    <Sheet open={line !== null} onClose={onClose} title={line?.displayName ?? ''}>
      {line ? <Form key={line.id} line={line} onClose={onClose} {...props} /> : null}
    </Sheet>
  );
}

function Form({
  line,
  options,
  onClose,
  onChange,
}: Omit<AmountSheetProps, 'line'> & { line: IngredientLine }) {
  const { t } = useTranslation();
  const { text: shown, exact } = amountOf(line, options);
  const [text, setText] = useState(shown);
  const factor = readFactor(text, line, options);
  const isWrong = text.trim() !== '' && factor === null;
  const apply = () => {
    if (factor === null) return;
    // Rounded amounts would change the recipe a little when nobody touched them.
    if (text !== shown) onChange(factor);
    onClose();
  };
  return (
    <View style={styles.form}>
      <Input
        label={t('recipe.haveAmount')}
        value={text}
        error={isWrong ? t('recipe.badAmount') : undefined}
        autoFocus
        selectTextOnFocus
        returnKeyType="done"
        onChangeText={setText}
        onSubmitEditing={apply}
      />
      <Text variant="small" color="inkMuted">
        {exact === null
          ? t('recipe.haveAmountHint')
          : `${t('recipe.exactly', { amount: exact })}. ${t('recipe.haveAmountHint')}`}
      </Text>
      <Button
        size="large"
        kind="primary"
        label={t('recipe.convert')}
        disabled={factor === null}
        onPress={apply}
      />
    </View>
  );
}

function readFactor(
  text: string,
  line: IngredientLine,
  { system, language, factsOf }: AmountOptions,
): number | null {
  const wanted = parseAmount(text, language);
  if (!wanted || line.quantity === null) return null;
  const facts = factsOf(line);
  const amount = { quantity: line.quantity, unit: line.unit };
  // A number alone means the unit that is shown.
  const unit = wanted.unit ?? convert(amount, system, facts).unit;
  const factor = factorFor(amount, { ...wanted, unit }, facts);
  return factor !== null && factor <= MOST ? factor : null;
}

const styles = StyleSheet.create({ form: { gap: space.lg, paddingTop: space.xs } });
