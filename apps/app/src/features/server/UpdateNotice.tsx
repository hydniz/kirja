import type { Release } from '@kirja/contracts';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Linking, StyleSheet, View } from 'react-native';
import { formatDate } from '@/lib/format';
import { space } from '@/theme/tokens';
import { Button, Section, Text } from '@/ui';
import { Command } from './Command';

const UPDATE = 'docker compose pull app && docker compose up -d';

/** A newer release: what changed and what to type. Kirja never updates itself. */
export function UpdateNotice({ release }: { release: Release }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  return (
    <Section title={t('serverAdmin.update', { version: release.version })}>
      <Text color="inkMuted">{formatDate(release.publishedAt)}</Text>
      {open ? <Text selectable>{release.notes}</Text> : null}
      <View style={styles.buttons}>
        {release.notes ? (
          <Button
            label={t(open ? 'common.less' : 'serverAdmin.changes')}
            onPress={() => setOpen(!open)}
          />
        ) : null}
        <Button
          label={t('serverAdmin.release')}
          onPress={() => void Linking.openURL(release.url)}
        />
      </View>
      <Text>{t('serverAdmin.howToUpdate')}</Text>
      <Command text={UPDATE} />
    </Section>
  );
}

const styles = StyleSheet.create({
  buttons: { flexDirection: 'row', flexWrap: 'wrap', gap: space.md },
});
