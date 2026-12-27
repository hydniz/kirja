import type { OvenMode } from '@kirja/contracts';
import { showTemperature, type RecipeContent, type UnitSystem } from '@kirja/core';
import type { TFunction } from 'i18next';
import { Pressable, StyleSheet } from 'react-native';
import { useTheme } from '@/theme/theme';
import { radius, space } from '@/theme/tokens';
import { CheckBox, Text } from '@/ui';

interface Task {
  id: string;
  title: string;
  detail: string;
}

/** Heating the oven comes before the first step, whichever step needs it. */
export function ovenTask(
  { steps }: Pick<RecipeContent, 'steps'>,
  { system, ovenMode, t }: { system: UnitSystem; ovenMode: OvenMode; t: TFunction },
): Task | null {
  const oven = steps.find((step) => step.temperature?.ovenMode)?.temperature;
  if (!oven) return null;
  const { value, unit, ovenMode: mode } = showTemperature(oven, system, ovenMode);
  return {
    id: 'prep:oven',
    title: t('cook.preheat'),
    detail: `${value} °${unit}${mode ? ` ${t(`oven.${mode}`)}` : ''}`,
  };
}

interface PrepTaskProps extends Task {
  isDone: boolean;
  onToggle: (id: string) => void;
}

export function PrepTask({ id, title, detail, isDone, onToggle }: PrepTaskProps) {
  const { colors } = useTheme();
  return (
    <Pressable
      role="checkbox"
      aria-checked={isDone}
      aria-label={`${title}, ${detail}`}
      onPress={() => onToggle(id)}
      style={[styles.row, { backgroundColor: colors.accentSoft }]}
    >
      <CheckBox isChecked={isDone} />
      <Text color={isDone ? 'inkMuted' : 'ink'} style={[styles.text, isDone && styles.done]}>
        {title} <Text variant="bodyBold">{detail}</Text>
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    minHeight: 52,
    padding: space.md,
    borderRadius: radius.control,
  },
  text: { flex: 1 },
  done: { textDecorationLine: 'line-through' },
});
