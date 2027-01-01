import { router, usePathname, type Href } from 'expo-router';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { countPending, countRejected } from '@/data/sync-engine';
import { useLive } from '@/data/use-live';
import { AiTag } from '@/features/ai/AiTag';
import { useServerFeatures, useServerOffer } from '@/features/ai/features';
import { useActiveHousehold } from '@/features/household/use-household';
import { loadTrash } from '@/features/recipes/store';
import { useReminderTime } from '@/features/reminders/reminder-times';
import { serverHint } from '@/features/server/server-health';
import { useServerInfo } from '@/features/server/use-server-info';
import { useSyncStatus, useUser } from '@/features/session/AppProvider';
import { withTour } from '@/features/tour/Tour';
import {
  BackButton,
  ListRow,
  Screen,
  Section,
  Spot,
  useSplitLayout,
  useWideLayout,
  type ListRowProps,
} from '@/ui';
import { useSettings, wantsNutrients } from './use-settings';

/** All settings by topic. On wide screens it stands next to the page that is open. */
export const SettingsList = withTour('settings', List);

function List() {
  const { t } = useTranslation();
  const user = useUser();
  const wide = useWideLayout();
  const household = useActiveHousehold();
  const reminders = useReminderCount();
  const offer = useServerOffer();
  const features = useServerFeatures();
  const groups = Object.values(features?.can ?? {});
  const active = groups.filter(Boolean).length;
  const aiState =
    active === 0
      ? t('common.off')
      : active === groups.length
        ? t('common.on')
        : t('ai.groupsOn', { count: active, total: groups.length });
  const connection = useConnectionState();
  const deleted = useLive(['trash'], (orm) => loadTrash(orm))?.length ?? 0;
  return (
    <Screen title={t('settings.title')} before={wide ? null : <BackButton />}>
      <Spot name="settings.you">
        <Row
          to="/settings/account"
          icon="person"
          label={user.displayName}
          detail={user.email || undefined}
        />
        <Row
          to="/settings/display"
          icon="contrast"
          label={t('settings.display')}
          detail={t('settings.displayDetail')}
        />
        <Row
          to="/settings/cooking"
          icon="pot"
          label={t('settings.cooking')}
          detail={t('settings.cookingDetail')}
        />
        <Row
          to="/settings/reminders"
          icon="bell"
          label={t('reminders.title')}
          detail={t('settings.remindersDetail')}
          value={reminders > 0 ? t('reminders.count', { count: reminders }) : undefined}
        />
        {offer?.ai ? (
          <Row
            to="/settings/ai"
            icon="document"
            label={t('ai.features')}
            detail={t('settings.aiDetail')}
            value={aiState}
          />
        ) : null}
      </Spot>
      <Group title={t('settings.shared')}>
        <Row
          to="/settings/household"
          icon="home"
          label={household?.name ?? t('household.title')}
          detail={t('settings.householdDetail')}
        />
        <Row
          to="/settings/catalog"
          icon="shopping"
          label={t('catalog.title')}
          detail={t('settings.catalogDetail')}
          mark={<AiTag group="ingredients" />}
        />
      </Group>
      <Spot name="settings.data">
        <Group title={t('settings.dataGroup')}>
          <Row
            to="/settings/connection"
            icon="link"
            label={t('settings.connection')}
            detail={t('settings.connectionDetail')}
            {...connection}
          />
          <Row
            to="/settings/data"
            icon="archive"
            label={t('data.title')}
            detail={t('settings.dataDetail')}
          />
          {offer?.apiKeys ? (
            <Row
              to="/settings/api-keys"
              icon="lock"
              label={t('apiKeys.title')}
              detail={t('settings.apiKeysDetail')}
            />
          ) : null}
          <Row
            to="/settings/trash"
            icon="trash"
            label={t('trash.title')}
            detail={t('settings.trashDetail')}
            value={deleted > 0 ? String(deleted) : undefined}
          />
        </Group>
      </Spot>
      {user.isAdmin ? <Administration /> : null}
      <Group title={t('settings.support')}>
        <Spot name="settings.help">
          <Row
            to="/settings/help"
            icon="question"
            label={t('help.title')}
            detail={t('settings.helpDetail')}
          />
        </Spot>
      </Group>
    </Screen>
  );
}

function Administration() {
  const { t } = useTranslation();
  const { info } = useServerInfo();
  const hint = serverHint(info);
  return (
    <Spot name="settings.admin">
      <Group title={t('settings.administration')}>
        <Row
          to="/settings/users"
          icon="people"
          label={t('users.title')}
          detail={t('settings.usersDetail')}
        />
        <Row
          to="/settings/server"
          icon="server"
          label={t('serverAdmin.title')}
          detail={t('settings.serverDetail')}
          value={
            hint === 'update'
              ? t('serverAdmin.update', { version: info?.update?.version })
              : hint
                ? t(`serverAdmin.hint.${hint}`)
                : undefined
          }
          attention={hint !== null}
        />
      </Group>
    </Spot>
  );
}

/** What a topic is called, above its rows. */
function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Section title={title}>
      <View>{children}</View>
    </Section>
  );
}

function Row({ to, ...props }: Omit<ListRowProps, 'onPress'> & { to: Href & string }) {
  const path = usePathname();
  const split = useSplitLayout();
  // The first page is already open next to the list.
  const isOpen = path === to || path.startsWith(`${to}/`);
  const isFirst = path === '/settings' && to === FIRST_PAGE;
  const isPart = to === '/settings/server' && serverPages.includes(path);
  return (
    <ListRow
      {...props}
      current={split && (isOpen || isFirst || isPart)}
      onPress={() => {
        if (path !== to) router.push(to);
      }}
    />
  );
}

const FIRST_PAGE = '/settings/display';
const serverPages = ['/settings/ai-usage', '/settings/report'];

/** How many of the things Kirja can speak up about are on. */
function useReminderCount(): number {
  const expiry = useReminderTime('expiry');
  const ahead = useReminderTime('ahead');
  const settings = useSettings();
  const nutrients = settings !== undefined && wantsNutrients(settings);
  return [expiry !== null, ahead !== null, nutrients].filter(Boolean).length;
}

/** Only says something when not everything is with the server yet. */
function useConnectionState(): Pick<ListRowProps, 'value' | 'attention'> {
  const { t } = useTranslation();
  const { failure } = useSyncStatus();
  const pending = useLive(['pending'], countPending) ?? 0;
  const rejected = useLive(['rejected'], countRejected) ?? 0;
  if (rejected > 0) return { value: t('sync.rejectedShort'), attention: true };
  if (failure === 'offline') return { value: t('sync.offlineShort') };
  if (failure) return { value: t('sync.failedShort'), attention: true };
  return { value: pending > 0 ? t('sync.pending', { count: pending }) : undefined };
}
