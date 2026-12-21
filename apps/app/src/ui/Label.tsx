import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { space } from '@/theme/tokens';
import { Icon } from './Icon';
import { Text } from './Text';

/** Whether a field has to be filled in. Shown next to its label. */
export type Need = 'required' | 'optional';

/**
 * `check` marks a field that a draft filled in with little certainty, such as an import from a
 * blurry photo.
 */
export function Label({ text, need, check }: { text: string; need?: Need; check?: boolean }) {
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
      {check ? <CheckMark /> : null}
    </View>
  );
}

export function CheckMark() {
  const { t } = useTranslation();
  return (
    <View style={styles.check}>
      <Icon name="warning" size={14} color="warning" />
      <Text variant="meta" color="warning">
        {t('common.check')}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  check: { flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'center' },
  row: { flexDirection: 'row', alignItems: 'baseline', gap: space.sm },
  need: { opacity: 0.8 },
});
