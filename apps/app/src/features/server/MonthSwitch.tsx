import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { formatMonth } from '@/lib/format';
import { space } from '@/theme/tokens';
import { IconButton, Text } from '@/ui';

interface MonthSwitchProps {
  month: string;
  /** The newest first. */
  months: readonly string[];
  onMonth: (month: string) => void;
}

/** Goes through the months the server knows something about. */
export function MonthSwitch({ month, months, onMonth }: MonthSwitchProps) {
  const { t } = useTranslation();
  const position = months.indexOf(month);
  const older = months[position + 1];
  const newer = months[position - 1];
  return (
    <View style={styles.month}>
      <IconButton
        icon="back"
        label={t('aiUsage.older')}
        disabled={!older}
        onPress={() => older && onMonth(older)}
      />
      <Text variant="bodyBold" aria-live="polite" style={styles.name}>
        {formatMonth(`${month}-01`)}
      </Text>
      <IconButton
        icon="forward"
        label={t('aiUsage.newer')}
        disabled={!newer}
        onPress={() => newer && onMonth(newer)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  month: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  name: { flex: 1, textAlign: 'center' },
});
