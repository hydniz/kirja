import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { InviteCode } from '@/features/household/InviteSheet';
import { TasterList } from '@/features/household/TasterList';
import { useActiveHousehold, useIsOwner, useMembers } from '@/features/household/use-household';
import { AiState } from '@/features/server/AiState';
import { ConnectPhone } from '@/features/server/ConnectPhone';
import { ServerSettings } from '@/features/server/ServerSettings';
import { useServerInfo } from '@/features/server/use-server-info';
import { useApp, useUser } from '@/features/session/AppProvider';
import { CookingPreferences } from '@/features/settings/CookingPreferences';
import { space } from '@/theme/tokens';
import { Button, Input, Screen, Section, Text } from '@/ui';

type Step = 'server' | 'kitchen' | 'devices' | 'ai';

/**
 * Short setup after registering. Admins also go through the server, everyone else only sees the
 * kitchen. Everything here can be changed later in the settings.
 */
export function Setup() {
  const { t } = useTranslation();
  const runtime = useApp();
  const household = useActiveHousehold();
  const members = useMembers(household?.id ?? '');
  const isOwner = useIsOwner(members);
  const { isAdmin } = useUser();
  const { info, failure, change } = useServerInfo();
  const [index, setIndex] = useState(0);
  const [name, setName] = useState<string | null>(null);
  const [inviting, setInviting] = useState(false);
  if (!household || !members || (isAdmin && !info && !failure)) return null;

  const steps: Step[] = info ? ['server', 'kitchen', 'devices', 'ai'] : ['kitchen'];
  const step = steps[Math.min(index, steps.length - 1)]!;
  const isLast = step === steps.at(-1);

  async function next() {
    const changed = name?.trim();
    if (household && changed && changed !== household.name) {
      await runtime.db.write((tx) => tx.update('households', household.id, { name: changed }));
    }
    if (isLast) await runtime.finishSetup();
    else setIndex(index + 1);
  }

  return (
    <Screen
      key={step}
      title={t(`setup.${step}`)}
      actions={
        <Button kind="quiet" label={t('setup.skip')} onPress={() => void runtime.finishSetup()} />
      }
    >
      <View style={styles.content}>
        {steps.length > 1 ? (
          <Text variant="small" color="inkMuted">
            {t('setup.step', { number: index + 1, count: steps.length })}
          </Text>
        ) : null}
        {step === 'server' && info ? <ServerSettings info={info} change={change} /> : null}
        {step === 'kitchen' ? (
          <>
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
          </>
        ) : null}
        {step === 'devices' && info ? (
          <>
            <Section title={t('serverAdmin.phone')}>
              <ConnectPhone publicUrl={info.publicUrl} />
            </Section>
            <Section title={t('setup.people')}>
              {inviting ? (
                <InviteCode householdId={household.id} publicUrl={info.publicUrl} />
              ) : (
                <View style={styles.row}>
                  <Button
                    icon="plus"
                    label={t('invites.create')}
                    onPress={() => setInviting(true)}
                  />
                </View>
              )}
            </Section>
          </>
        ) : null}
        {step === 'ai' && info ? <AiState model={info.ai} /> : null}
        <View style={styles.row}>
          {index > 0 ? (
            <Button size="large" label={t('common.back')} onPress={() => setIndex(index - 1)} />
          ) : null}
          <Button
            size="large"
            grow
            kind="primary"
            label={t(isLast ? 'setup.done' : 'setup.next')}
            onPress={() => void next()}
          />
        </View>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { gap: space.lg, maxWidth: 520 },
  row: { flexDirection: 'row', gap: space.md },
});
