import { api } from '@kirja/contracts';
import { desc } from 'drizzle-orm';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { countPending } from '@/data/sync-engine';
import { rejectedChanges } from '@/data/schema';
import { useLive } from '@/data/use-live';
import { useServerFeatures } from '@/features/ai/features';
import { useActiveHousehold } from '@/features/household/use-household';
import { followAppLanguage } from '@/features/recipes/languages';
import { useApp, useSyncStatus, useUser } from '@/features/session/AppProvider';
import { useServerInfo } from '@/features/server/use-server-info';
import { ServerForm } from '@/features/session/ServerForm';
import { CookingPreferences } from '@/features/settings/CookingPreferences';
import { RecipeLanguages } from '@/features/settings/RecipeLanguages';
import { useChangeSettings, useSettings } from '@/features/settings/use-settings';
import { DataSection } from '@/features/transfer/DataSection';
import { languageChoices, setLanguage, storedLanguage } from '@/i18n';
import { formatMoment } from '@/lib/format';
import { isWeb } from '@/lib/platform';
import { themeChoices, useTheme } from '@/theme/theme';
import { space } from '@/theme/tokens';
import {
  BackButton,
  Button,
  Field,
  ListRow,
  Notice,
  Screen,
  Section,
  Sheet,
  Tabs,
  Text,
  useWideLayout,
} from '@/ui';

/** Languages are always listed by their own name, whatever the current language is. */
const languageNames = { de: 'Deutsch', en: 'English' };

export default function SettingsScreen() {
  const { t, i18n } = useTranslation();
  const settings = useSettings();
  const change = useChangeSettings();
  const { choice, setChoice } = useTheme();
  const user = useUser();
  const { info: server } = useServerInfo();
  const household = useActiveHousehold();
  const wide = useWideLayout();
  const [language, setLanguageState] = useState(storedLanguage);
  return (
    <Screen title={t('settings.title')} before={wide ? null : <BackButton />}>
      <View>
        <ListRow
          icon="person"
          label={user.displayName}
          value={user.email}
          onPress={() => router.push('/settings/account')}
        />
        <ListRow
          icon="home"
          label={household?.name ?? ''}
          value={t('household.title')}
          onPress={() => router.push('/settings/household')}
        />
        <ListRow
          icon="shopping"
          label={t('catalog.title')}
          onPress={() => router.push('/settings/catalog')}
        />
        {user.isAdmin ? (
          <ListRow
            icon="people"
            label={t('users.title')}
            value={t('users.admin')}
            onPress={() => router.push('/settings/users')}
          />
        ) : null}
        {user.isAdmin ? (
          <ListRow
            icon="server"
            label={t('serverAdmin.title')}
            value={
              server?.update
                ? t('serverAdmin.update', { version: server.update.version })
                : undefined
            }
            onPress={() => router.push('/settings/server')}
          />
        ) : null}
      </View>
      <View style={styles.choices}>
        <Field label={t('settings.language')}>
          <Tabs
            label={t('settings.language')}
            value={language}
            options={languageChoices.map((value) => ({
              value,
              label: value === 'system' ? t('settings.system') : languageNames[value],
            }))}
            onChange={(value) => {
              setLanguageState(value);
              const before = i18n.language;
              void setLanguage(value).then(() => {
                if (!settings) return;
                const recipeLanguages = followAppLanguage(
                  settings.recipeLanguages,
                  before,
                  i18n.language,
                );
                return change({ recipeLanguages });
              });
            }}
          />
        </Field>
        <Field label={t('settings.theme')}>
          <Tabs
            label={t('settings.theme')}
            value={choice}
            options={themeChoices.map((value) => ({ value, label: t(`settings.${value}`) }))}
            onChange={setChoice}
          />
        </Field>
        <CookingPreferences />
      </View>
      <RecipeLanguages />
      <AiSection />
      <SyncSection />
      <DataSection />
      {isWeb ? null : <ServerSection />}
    </Screen>
  );
}

/** Whether this server offers AI, and how much of the daily limit is used. */
function AiSection() {
  const { t } = useTranslation();
  const features = useServerFeatures();
  const { api: client } = useApp();
  const [usage, setUsage] = useState<{ used: number; limit: number } | null>(null);
  useEffect(() => {
    if (!features?.ai) return;
    client.call(api.aiUsage).then(setUsage, () => undefined);
  }, [client, features?.ai]);
  if (!features) return null;
  return (
    <Section title={t('ai.title')}>
      <Text color="inkMuted">
        {features.ai
          ? usage
            ? t('ai.usage', { used: usage.used, limit: usage.limit })
            : t('ai.on')
          : t('ai.off')}
      </Text>
    </Section>
  );
}

function SyncSection() {
  const { t } = useTranslation();
  const { db, sync } = useApp();
  const { running, failure } = useSyncStatus();
  const pending = useLive(['pending'], countPending);
  const last = useLive(['lastSyncedAt'], () => db.readMeta('lastSyncedAt'));
  const rejected = useLive(['rejected'], (orm) =>
    orm.select().from(rejectedChanges).orderBy(desc(rejectedChanges.id)),
  );
  return (
    <Section
      title={t('sync.title')}
      action={<Button label={t('sync.now')} disabled={running} onPress={() => void sync.run()} />}
    >
      <View style={styles.status}>
        <Text color="inkMuted">
          {failure
            ? t(`errors.${failure}`)
            : last
              ? t('sync.last', { time: formatMoment(last) })
              : t('sync.never')}
        </Text>
        {pending ? <Text color="inkMuted">{t('sync.pending', { count: pending })}</Text> : null}
      </View>
      {failure === 'session_expired' || failure === 'unauthorized' ? (
        <Notice text={t('sync.signInAgain')}>
          <Button label={t('account.signIn')} onPress={() => router.push('/sign-in')} />
        </Notice>
      ) : null}
      {rejected && rejected.length > 0 ? (
        <Notice text={t('sync.rejected', { count: rejected.length })}>
          <Button
            label={t('common.ok')}
            onPress={() =>
              void db.write(async (tx) => {
                await tx.orm.delete(rejectedChanges);
                tx.touch('rejected_changes');
              })
            }
          />
        </Notice>
      ) : null}
    </Section>
  );
}

function ServerSection() {
  const { t } = useTranslation();
  const runtime = useApp();
  const [open, setOpen] = useState(false);
  const pending = useLive(['pending'], countPending);
  return (
    <Section
      title={t('server.title')}
      action={<Button label={t('server.change')} onPress={() => setOpen(true)} />}
    >
      <Text color="inkMuted">{runtime.api.baseUrl}</Text>
      <Sheet open={open} onClose={() => setOpen(false)} title={t('server.change')}>
        <View style={styles.sheet}>
          <Notice text={t(pending ? 'server.losePending' : 'server.loseLocal')} />
          <ServerForm
            initial=""
            onConnect={async (address) => {
              await runtime.sync.run();
              await runtime.api.call(api.logout).catch(() => undefined);
              await runtime.leave();
              runtime.connect(address);
            }}
          />
        </View>
      </Sheet>
    </Section>
  );
}

const styles = StyleSheet.create({
  choices: { gap: space.lg, maxWidth: 420 },
  status: { flexDirection: 'row', flexWrap: 'wrap', gap: space.lg },
  sheet: { gap: space.lg, paddingTop: space.xs },
});
