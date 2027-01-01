import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Platform, StyleSheet, View } from 'react-native';
import { shareText } from '@/lib/share';
import { useTheme } from '@/theme/theme';
import { radius, space } from '@/theme/tokens';
import { IconButton, Text } from '@/ui';

/** Something to type on the server, Kirja itself never runs it. */
export function Command({ text }: { text: string }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const [copied, setCopied] = useState(false);
  return (
    <View style={[styles.box, { backgroundColor: colors.chip }]}>
      <Text selectable style={styles.text}>
        {text}
      </Text>
      <IconButton
        icon={copied ? 'check' : 'copy'}
        kind="quiet"
        label={t(copied ? 'common.copied' : 'common.copy')}
        onPress={() => void shareText(text).then(setCopied)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    paddingLeft: space.md,
    borderRadius: radius.control,
  },
  text: {
    flex: 1,
    paddingVertical: space.sm,
    fontFamily: Platform.select({ ios: 'Menlo', default: 'monospace' }),
    fontSize: 14,
  },
});
