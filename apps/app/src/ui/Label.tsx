import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { space } from '@/theme/tokens';
import { Text } from './Text';

/** Whether a field has to be filled in. Shown next to its label. */
export type Need = 'required' | 'optional';

export function Label({ text, need }: { text: string; need?: Need }) {
  const { t } = useTranslation();
  return (
    <View style={styles.row}>
      <Text variant="meta" color="inkMuted">
        {text}
      </Text>
      {need ? (
        <Text
          variant="meta"
          color={need === 'required' ? 'accent' : 'inkMuted'}
          style={styles.need}
        >
          {t(`common.${need}`)}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'baseline', gap: space.sm },
  need: { opacity: 0.8 },
});
