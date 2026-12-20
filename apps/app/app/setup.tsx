import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { TasterList } from '@/features/household/TasterList';
import { useActiveHousehold, useIsOwner, useMembers } from '@/features/household/use-household';
import { useApp } from '@/features/session/AppProvider';
import { CookingPreferences } from '@/features/settings/CookingPreferences';
import { space } from '@/theme/tokens';
import { Button, Input, Screen, Section } from '@/ui';

/** Short setup after registering. Everything here can be changed later in the settings. */
export default function SetupScreen() {
  const { t } = useTranslation();
  const runtime = useApp();
  const household = useActiveHousehold();
  const members = useMembers(household?.id ?? '');
  const isOwner = useIsOwner(members);
  const [name, setName] = useState<string | null>(null);
  if (!household || !members) return null;

  async function finish() {
    const changed = name?.trim();
    if (household && changed && changed !== household.name) {
      await runtime.db.write((tx) => tx.update('households', household.id, { name: changed }));
    }
    await runtime.finishSetup();
  }

  return (
    <Screen
      title={t('setup.title')}
      actions={
        <Button kind="quiet" label={t('setup.skip')} onPress={() => void runtime.finishSetup()} />
      }
    >
      <View style={styles.content}>
        {isOwner ? (
          <Input
            label={t('household.name')}
            value={name ?? household.name}
            onChangeText={setName}
            maxLength={200}
          />
        ) : null}
        <CookingPreferences />
        <Section title={t('setup.eaters')}>
          <TasterList householdId={household.id} />
        </Section>
        <Button size="large" kind="primary" label={t('setup.done')} onPress={() => void finish()} />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({ content: { gap: space.lg, maxWidth: 520 } });
