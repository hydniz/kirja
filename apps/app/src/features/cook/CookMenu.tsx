import { formatNumber } from '@kirja/core';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { round, stepFor } from '@/features/recipes/servings';
import { space } from '@/theme/tokens';
import { ListRow, Sheet, Stepper, Text } from '@/ui';

interface CookMenuProps {
  open: boolean;
  onClose: () => void;
  servings: number;
  onServings: (servings: number) => void;
  isOverview: boolean;
  onOverview: (isOverview: boolean) => void;
  onTimer: () => void;
  onFinish: () => void;
}

/** What is needed now and then while cooking, so that the step has the screen to itself. */
export function CookMenu({ open, onClose, servings, isOverview, ...on }: CookMenuProps) {
  const { t, i18n } = useTranslation();
  const then = (action: () => void) => () => {
    onClose();
    action();
  };
  return (
    <Sheet open={open} onClose={onClose} title={t('common.more')}>
      <View style={styles.servings}>
        <Text style={styles.grow}>{t('cook.servings')}</Text>
        <Stepper
          value={servings}
          min={stepFor(servings, -1)}
          max={999}
          step={stepFor(servings, 1)}
          onChange={on.onServings}
          text={formatNumber(round(servings), i18n.language, true)}
          decreaseLabel={t('recipe.decrease')}
          increaseLabel={t('recipe.increase')}
        />
      </View>
      <ListRow icon="clock" label={t('timers.new')} onPress={then(on.onTimer)} />
      <ListRow
        icon="document"
        label={t(isOverview ? 'cook.oneByOne' : 'cook.allSteps')}
        onPress={then(() => on.onOverview(!isOverview))}
      />
      <ListRow icon="check" label={t('cook.finishNow')} onPress={then(on.onFinish)} />
    </Sheet>
  );
}

const styles = StyleSheet.create({
  servings: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 56 },
  grow: { flex: 1 },
});
