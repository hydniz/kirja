import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { useServerOffer, wantsAi } from '@/features/ai/features';
import { InviteCode } from '@/features/household/InviteSheet';
import { TasterList } from '@/features/household/TasterList';
import { useActiveHousehold, useIsOwner, useMembers } from '@/features/household/use-household';
import { AiState } from '@/features/server/AiState';
import { ConnectPhone } from '@/features/server/ConnectPhone';
import { ServerSettings } from '@/features/server/ServerSettings';
import { useServerInfo } from '@/features/server/use-server-info';
import { useApp, useUser } from '@/features/session/AppProvider';
import { Reminders } from '@/features/reminders/Reminders';
import { useReminderTime } from '@/features/reminders/reminder-times';
import { askForNotifications } from '@/features/timers/notify';
import { OvenField, UnitsField } from '@/features/settings/CookingPreferences';
import { DisplayOfDevice } from '@/features/settings/DisplayOptions';
import { useChangeSettings } from '@/features/settings/use-settings';
import { space } from '@/theme/tokens';
import { Button, Input, Screen, Section, Tabs, Text } from '@/ui';

type Step = 'look' | 'server' | 'kitchen' | 'reminders' | 'devices' | 'ai';

/**
 * Short setup after registering, one question per page. Admins also go through the server. It
 * begins with the size of the text, so that everything after it can be read. Everything here can
 * be changed later in the settings.
 */
export function Setup() {
  const { t } = useTranslation();
  const runtime = useApp();
  const household = useActiveHousehold();
  const members = useMembers(household?.id ?? '');
  const isOwner = useIsOwner(members);
  const { isAdmin } = useUser();
  const { info, failure, change: changeServer } = useServerInfo();
  const [index, setIndex] = useState(0);
  const [name, setName] = useState<string | null>(null);
  const [inviting, setInviting] = useState(false);
  const offer = useServerOffer();
  const change = useChangeSettings();
  const [usesAi, setUsesAi] = useState<boolean | null>(null);
  const reminds = [useReminderTime('ahead'), useReminderTime('expiry')].some(
    (time) => time !== null,
  );
  if (!household || !members || (isAdmin && !info && !failure)) return null;

  const steps = [
    'look',
    info && 'server',
    'kitchen',
    'reminders',
    info && 'devices',
    (info || offer?.ai) && 'ai',
  ].filter((name): name is Step => Boolean(name));
  const step = steps[Math.min(index, steps.length - 1)]!;
  const isLast = step === steps.at(-1);

  async function next() {
    const changed = name?.trim();
    if (household && changed && changed !== household.name) {
      await runtime.db.write((tx) => tx.update('households', household.id, { name: changed }));
    }
    // Browsers and phones only ask after a tap.
    if (step === 'reminders' && reminds) void askForNotifications();
    if (step === 'ai' && usesAi !== null) await change({ disabledAiFeatures: wantsAi(usesAi) });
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
        {step === 'look' ? (
          <>
            <DisplayOfDevice short />
            <Text color="inkMuted">{t('setup.lookHint')}</Text>
          </>
        ) : null}
        {step === 'reminders' ? <Reminders /> : null}
        {step === 'server' && info ? <ServerSettings info={info} change={changeServer} /> : null}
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
            <UnitsField />
            <OvenField />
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
        {step === 'ai' && offer?.ai ? (
          <>
            <Text>{t('setup.aiText')}</Text>
            <Tabs
              label={t('setup.ai')}
              value={usesAi === null ? null : usesAi ? 'yes' : 'no'}
              options={[
                { value: 'yes', label: t('setup.aiYes') },
                { value: 'no', label: t('setup.aiNo') },
              ]}
              onChange={(answer) => setUsesAi(answer === 'yes')}
            />
            <Text color="inkMuted">{t('setup.aiLater')}</Text>
          </>
        ) : null}
        <View style={styles.row}>
          {index > 0 ? (
            <Button size="large" label={t('common.back')} onPress={() => setIndex(index - 1)} />
          ) : null}
          <Button
            size="large"
            grow
            kind="primary"
            disabled={step === 'ai' && offer?.ai === true && usesAi === null}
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
