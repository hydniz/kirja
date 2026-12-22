import type { IngredientLine, OvenMode } from '@kirja/contracts';
import { ingredientLines, showTemperature, type RecipeContent, type UnitSystem } from '@kirja/core';
import type { TFunction } from 'i18next';
import { Pressable, StyleSheet, View } from 'react-native';
import { useTheme } from '@/theme/theme';
import { radius, space } from '@/theme/tokens';
import { Icon, Text } from '@/ui';

export interface PrepTask {
  id: string;
  title: string;
  detail: string;
}

interface PrepOptions {
  amountFor: (line: IngredientLine) => string;
  system: UnitSystem;
  ovenMode: OvenMode;
  t: TFunction;
}

/** What can be done before the first step: heat the oven, chop, grate, let warm up. */
export function prepTasks(
  content: Pick<RecipeContent, 'ingredientGroups' | 'steps'>,
  { amountFor, system, ovenMode, t }: PrepOptions,
): PrepTask[] {
  const oven = content.steps.find((step) => step.temperature?.ovenMode)?.temperature;
  const tasks: PrepTask[] = [];
  if (oven) {
    const { value, unit, ovenMode: mode } = showTemperature(oven, system, ovenMode);
    tasks.push({
      id: 'prep:oven',
      title: t('cook.preheat'),
      detail: `${value} °${unit}${mode ? ` ${t(`oven.${mode}`)}` : ''}`,
    });
  }
  for (const line of ingredientLines(content)) {
    if (!line.preparation) continue;
    tasks.push({
      id: `prep:${line.id}`,
      title: [amountFor(line), line.displayName].filter(Boolean).join(' '),
      detail: line.preparation,
    });
  }
  return tasks;
}

interface PrepListProps {
  tasks: readonly PrepTask[];
  checked: ReadonlySet<string>;
  onToggle: (id: string) => void;
}

export function PrepList({ tasks, checked, onToggle }: PrepListProps) {
  const { colors } = useTheme();
  return (
    <View>
      {tasks.map(({ id, title, detail }) => {
        const isDone = checked.has(id);
        return (
          <Pressable
            key={id}
            role="checkbox"
            aria-checked={isDone}
            aria-label={`${title}, ${detail}`}
            onPress={() => onToggle(id)}
            style={[styles.row, { borderBottomColor: colors.line }]}
          >
            <View
              style={[
                styles.box,
                { borderColor: isDone ? colors.ink : colors.lineStrong },
                isDone && { backgroundColor: colors.ink },
              ]}
            >
              {isDone ? <Icon name="check" size={16} color="bg" /> : null}
            </View>
            <View style={styles.text}>
              <Text variant="listTitle" color={isDone ? 'inkMuted' : 'ink'}>
                {title}
              </Text>
              <Text color="inkMuted" style={isDone && styles.done}>
                {detail}
              </Text>
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.lg,
    minHeight: 60,
    paddingVertical: space.sm,
    borderBottomWidth: 1,
  },
  box: {
    width: 26,
    height: 26,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderRadius: radius.control,
  },
  text: { flex: 1 },
  done: { textDecorationLine: 'line-through' },
});
