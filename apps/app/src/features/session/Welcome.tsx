import { api, type MetaResponse } from '@kirja/contracts';
import { parseServerAddress } from '@kirja/core';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { setLanguage } from '@/i18n';
import { isWeb } from '@/lib/platform';
import { space } from '@/theme/tokens';
import { Button, Notice, Tabs, Text } from '@/ui';
import { AccountForm } from './AccountForm';
import { useApp, useSession } from './AppProvider';
import { OpenInApp } from './OpenInApp';
import { ServerForm, versionProblem } from './ServerForm';

const languages = [
  { value: 'de', label: 'Deutsch' },
  { value: 'en', label: 'English' },
] as const;

interface WelcomeProps {
  inviteCode?: string;
  /** Address from a link, only filled in. Nobody is connected without looking at it. */
  server?: string;
}

/** First screen without an account: language, server, then sign in or register. */
export function Welcome({ inviteCode, server }: WelcomeProps) {
  const { t, i18n } = useTranslation();
  const insets = useSafeAreaInsets();
  const runtime = useApp();
  const { endedElsewhere } = useSession();
  const [address, setAddress] = useState(runtime.api.baseUrl);
  const [meta, setMeta] = useState<MetaResponse | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [offline, setOffline] = useState(false);
  const isOther = server !== undefined && parseServerAddress(server) !== address;
  const needsServer = !isWeb && (address === '' || isOther);

  useEffect(() => {
    if (needsServer) return;
    let active = true;
    runtime.api.call(api.meta).then(
      (result) => active && setMeta(result),
      () => active && setOffline(true),
    );
    return () => {
      active = false;
    };
  }, [runtime, address, attempt, needsServer]);

  const problem = meta ? versionProblem(meta) : null;
  return (
    <ScrollView
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={[
        styles.page,
        { paddingTop: insets.top + space.xxxl, paddingBottom: insets.bottom + space.xxl },
      ]}
    >
      <View style={styles.header}>
        <Text variant="display" style={styles.wordmark}>
          Kirja
        </Text>
        <View style={styles.languages}>
          <Tabs
            label={t('settings.language')}
            value={i18n.language === 'de' ? 'de' : 'en'}
            options={languages}
            onChange={(code) => void setLanguage(code)}
          />
        </View>
      </View>
      {endedElsewhere ? <Notice text={t('account.endedElsewhere')} /> : null}
      <OpenInApp path={inviteCode ? `invite/${inviteCode}` : 'welcome'} />
      {needsServer ? (
        <ServerForm
          initial={server ?? ''}
          onConnect={(next, found) => {
            runtime.connect(next);
            setMeta(found);
            setAddress(next);
          }}
        />
      ) : null}
      {!needsServer && !meta && offline ? (
        <Notice text={t('server.unreachable')}>
          <Button
            label={t('common.retry')}
            onPress={() => {
              setOffline(false);
              setAttempt(attempt + 1);
            }}
          />
        </Notice>
      ) : null}
      {problem ? <Notice text={t(problem)} /> : null}
      {!needsServer && meta && !problem ? (
        <AccountForm
          registration={meta.features.registration}
          initialMode={inviteCode ? 'register' : 'signIn'}
          inviteCode={inviteCode}
        />
      ) : null}
      {!isWeb && !needsServer ? (
        <View style={styles.server}>
          <Text variant="small" color="inkMuted" style={styles.address} numberOfLines={1}>
            {address}
          </Text>
          <Button
            label={t('server.change')}
            onPress={() => {
              setMeta(null);
              setAddress('');
            }}
          />
        </View>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: {
    flexGrow: 1,
    width: '100%',
    maxWidth: 440,
    alignSelf: 'center',
    paddingHorizontal: space.xl,
    gap: space.xl,
  },
  header: { flexDirection: 'row', alignItems: 'center', marginBottom: space.md },
  wordmark: { flex: 1 },
  languages: { width: 176 },
  server: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  address: { flex: 1 },
});
