import type { ServerInfo } from '@kirja/contracts';
import { Redirect, useLocalSearchParams } from 'expo-router';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { AiState } from '@/features/server/AiState';
import { AiWarning } from '@/features/server/AiWarning';
import { ConnectPhone } from '@/features/server/ConnectPhone';
import { Backup, Health } from '@/features/server/Health';
import { Messages } from '@/features/server/Messages';
import { serverParts, type ServerPart } from '@/features/server/parts';
import { ServerSettings } from '@/features/server/ServerSettings';
import { TestAi } from '@/features/server/TestAi';
import { useServerInfo } from '@/features/server/use-server-info';
import { failureText } from '@/lib/failure-text';
import { BackButton, LoadFailed, Screen } from '@/ui';

export default function ServerPartScreen() {
  const { part } = useLocalSearchParams<{ part: string }>();
  const known = serverParts.find((name) => name === part);
  return known ? <PartPage key={known} part={known} /> : <Redirect href="/settings/server" />;
}

function PartPage({ part }: { part: ServerPart }) {
  const { t } = useTranslation();
  const { info, failure, load, change } = useServerInfo();
  const { title, help } = {
    health: { title: t('serverAdmin.health'), help: t('serverAdmin.healthHelp') },
    backup: { title: t('serverAdmin.backup'), help: t('serverAdmin.backupHelp') },
    messages: { title: t('messages.title'), help: t('messages.about') },
    access: { title: t('serverAdmin.accessTitle'), help: undefined },
    phone: { title: t('serverAdmin.phone'), help: t('help.phoneAnswer') },
    ai: { title: t('serverAdmin.aiTitle'), help: t('serverAdmin.aiHelp') },
  }[part];
  const content = (now: ServerInfo): ReactNode => {
    const { health } = now;
    switch (part) {
      case 'health':
        return health ? <Health health={health} version={now.version} /> : null;
      case 'backup':
        return health ? <Backup health={health} /> : null;
      case 'messages':
        return now.messagesTo === undefined ? null : <Messages host={now.messagesTo} />;
      case 'access':
        return <ServerSettings info={now} change={change} />;
      case 'phone':
        return <ConnectPhone publicUrl={now.publicUrl} />;
      case 'ai':
        return (
          <>
            <AiState model={now.ai} />
            {health?.aiWarnings ? <AiWarning warnings={health.aiWarnings} /> : null}
            {now.ai && health ? <TestAi /> : null}
          </>
        );
    }
  };
  return (
    <Screen title={title} help={help} before={<BackButton fallback="/settings/server" />}>
      {failure ? <LoadFailed text={failureText(t, failure)} onRetry={() => void load()} /> : null}
      {info ? content(info) : null}
    </Screen>
  );
}
