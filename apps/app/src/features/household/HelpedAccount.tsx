import { api, displaySchema, type Display } from '@kirja/contracts';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { useSharedAddress } from '@/features/server/ConnectPhone';
import { useApp } from '@/features/session/AppProvider';
import { DisplayOptions } from '@/features/settings/DisplayOptions';
import { isWeb } from '@/lib/platform';
import { shareText } from '@/lib/share';
import { useAction } from '@/lib/use-action';
import { space } from '@/theme/tokens';
import { Button, Input, Notice, QrCode, Section, Sheet, Switch, Text } from '@/ui';

const easy = displaySchema.parse({ textSize: 'large', calm: true, simple: true });

interface HelpedAccountSheetProps {
  open: boolean;
  onClose: () => void;
  householdId: string;
}

/** Sets up an account for someone who should not have to type anything. */
export function HelpedAccountSheet({ open, onClose, householdId }: HelpedAccountSheetProps) {
  const { t } = useTranslation();
  return (
    <Sheet open={open} onClose={onClose} title={t('helped.create')}>
      {open ? <NewAccount householdId={householdId} /> : null}
    </Sheet>
  );
}

function NewAccount({ householdId }: { householdId: string }) {
  const { t, i18n } = useTranslation();
  const { api: client, sync } = useApp();
  const [name, setName] = useState('');
  const [display, setDisplay] = useState<Display>(easy);
  const [code, setCode] = useState<string | null>(null);
  const { run, busy, error } = useAction();
  if (code) return <StartCode code={code} />;
  const create = () =>
    run(async () => {
      const created = await client.call(api.createHelpedAccount, {
        params: { id: householdId },
        body: {
          displayName: name.trim(),
          locale: i18n.language === 'de' ? 'de' : 'en',
          display,
        },
      });
      setCode(created.code);
      await sync.run();
    });
  return (
    <View style={styles.form}>
      <Text color="inkMuted">{t('helped.help')}</Text>
      <Input
        label={t('helped.name')}
        value={name}
        onChangeText={setName}
        maxLength={80}
        autoFocus
        error={error}
      />
      <DisplayOptions value={display} onChange={(next) => setDisplay({ ...display, ...next })} />
      <Button
        size="large"
        kind="primary"
        label={t('helped.make')}
        disabled={busy || name.trim() === ''}
        onPress={() => void create()}
      />
    </View>
  );
}

/** For members whose account was set up from here: another code when a device is new or lost. */
export function NewStartCode({ householdId, userId }: { householdId: string; userId: string }) {
  const { t } = useTranslation();
  const { api: client } = useApp();
  const [code, setCode] = useState<string | null>(null);
  const [endSessions, setEndSessions] = useState(false);
  const { run, busy, error } = useAction();
  const [helped, setHelped] = useState<{ display: Display } | null>(null);
  useEffect(() => {
    let active = true;
    client.call(api.helpedAccounts, { params: { id: householdId } }).then(
      ({ accounts }) =>
        active && setHelped(accounts.find((account) => account.userId === userId) ?? null),
      // Without a connection no code can be made either, the rest of the sheet still works.
      () => undefined,
    );
    return () => {
      active = false;
    };
  }, [client, householdId, userId]);
  const [changed, setChanged] = useState<Partial<Display>>({});
  if (!helped) return null;
  if (code) return <StartCode code={code} />;
  const display = { ...helped.display, ...changed };
  const create = () =>
    run(async () => {
      const params = { id: householdId, userId };
      const body = { display, endSessions };
      setCode((await client.call(api.renewStartCode, { params, body })).code);
    });
  return (
    <Section title={t('helped.newCode')} help={t('helped.newCodeHelp')}>
      <DisplayOptions value={display} onChange={(next) => setChanged({ ...changed, ...next })} />
      <Switch label={t('helped.endSessions')} value={endSessions} onChange={setEndSessions} />
      {error ? (
        <Text color="accent" role="alert">
          {error}
        </Text>
      ) : null}
      <Button size="large" label={t('helped.show')} disabled={busy} onPress={() => void create()} />
    </Section>
  );
}

function StartCode({ code }: { code: string }) {
  const { t } = useTranslation();
  const { api: client } = useApp();
  const shared = useSharedAddress();
  const [copied, setCopied] = useState(false);
  const link = `${shared ?? (isWeb ? window.location.origin : client.baseUrl)}/start/${code}`;
  return (
    <View style={styles.form}>
      {shared ? (
        <>
          <Text>{t('helped.scan')}</Text>
          <QrCode text={link} label={t('helped.scan')} />
        </>
      ) : (
        <Notice text={t('helped.onlyLocal')} />
      )}
      <Text color="inkMuted">{t('helped.valid')}</Text>
      <Button
        size="large"
        label={t(copied ? 'invites.copied' : isWeb ? 'invites.copy' : 'invites.share')}
        onPress={() => void shareText(link).then(setCopied)}
      />
    </View>
  );
}

const styles = StyleSheet.create({ form: { gap: space.lg, paddingTop: space.xs } });
