import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { space } from '@/theme/tokens';
import { useHelp } from './Help';
import { Icon } from './Icon';
import { Text } from './Text';

/** Whether a field has to be filled in. Shown next to its label. */
export type Need = 'required' | 'optional';

/**
 * `check` marks a field that a draft filled in with little certainty, such as an import from a
 * blurry photo.
 */
export function Label({
  text,
  need,
  check,
  help,
}: {
  text: string;
  need?: Need;
  check?: boolean;
  /** Explains the field when someone asks for it. */
  help?: string;
}) {
  const { t } = useTranslation();
  const explained = useHelp(text, help);
  const row = (
    <View style={[styles.row, help !== undefined && styles.withHelp]}>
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
      {explained.button}
    </View>
  );
  if (!explained.text) return row;
  return (
    <View style={styles.explained}>
      {row}
      {explained.text}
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
  withHelp: { alignItems: 'center', gap: space.xs },
  explained: { gap: space.xs, paddingBottom: space.xs },
  need: { opacity: 0.8 },
});
