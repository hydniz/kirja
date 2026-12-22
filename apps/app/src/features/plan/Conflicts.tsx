import { router } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';
import { useIngredientFacts } from '@/features/recipes/use-recipe';
import { WarningReasons } from '@/features/recipes/WarningReasons';
import { useTheme } from '@/theme/theme';
import { radius, space } from '@/theme/tokens';
import { Button, Icon, Text } from '@/ui';
import type { Conflict } from './use-plan';

interface ConflictsProps {
  conflicts: readonly Conflict[];
  /** Before the person leaves for the settings. */
  onLeave?: () => void;
}

/** One line per person the dish does not suit. A tap tells which rule it is and where from. */
export function Conflicts({ conflicts, onLeave }: ConflictsProps) {
  return conflicts.map((conflict) => (
    <ConflictLine key={conflict.tasterId} conflict={conflict} onLeave={onLeave} />
  ));
}

function ConflictLine({
  conflict,
  onLeave,
}: { conflict: Conflict } & Pick<ConflictsProps, 'onLeave'>) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const [isOpen, setOpen] = useState(false);
  const factsOf = useIngredientFacts();
  const { name, disliked, warnings } = conflict;
  const ingredients = [...new Set(warnings.map((warning) => warning.name))].join(', ');
  return (
    <View style={[styles.box, isOpen && { backgroundColor: colors.chip }]}>
      <Pressable
        role="button"
        aria-expanded={isOpen}
        onPress={() => setOpen(!isOpen)}
        style={({ pressed }) => [styles.line, pressed && styles.pressed]}
      >
        <Icon name="warning" size={14} color="warning" />
        <Text variant="meta" style={styles.text}>
          {warnings.length > 0
            ? t('plan.conflict', { name, ingredients })
            : t('plan.dislikes', { name })}
        </Text>
        <Icon name="info" size={16} color="inkMuted" />
      </Pressable>
      {isOpen ? (
        <View style={styles.reasons}>
          <WarningReasons warnings={warnings} person={name} color="ink" />
          {disliked ? <Text variant="small">{t('reason.disliked', { name })}</Text> : null}
          {warnings.length > 0 ? (
            <View style={styles.row}>
              <Button
                label={t('catalog.title')}
                onPress={() => {
                  onLeave?.();
                  const { name: displayName, ingredientId } = warnings[0]!;
                  const search = factsOf({ displayName, ingredientId }).entry?.name ?? displayName;
                  router.push({ pathname: '/settings/catalog', params: { search } });
                }}
              />
              <Button
                label={t('reason.change')}
                onPress={() => {
                  onLeave?.();
                  router.push('/settings/household');
                }}
              />
            </View>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { borderRadius: radius.control, paddingHorizontal: space.sm },
  line: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 32 },
  pressed: { opacity: 0.6 },
  text: { flexShrink: 1 },
  reasons: { gap: space.sm, paddingBottom: space.sm },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
});
