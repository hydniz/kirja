import { api } from '@kirja/contracts';
import { useEffect, useEffectEvent, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { useSharedAddress } from '@/features/server/ConnectPhone';
import { useApp } from '@/features/session/AppProvider';
import { formatDate } from '@/lib/format';
import { isWeb } from '@/lib/platform';
import { shareText } from '@/lib/share';
import { useAction } from '@/lib/use-action';
import { space } from '@/theme/tokens';
import { Button, QrCode, Sheet, Text } from '@/ui';

interface InviteSheetProps {
  open: boolean;
  onClose: () => void;
  /** Null invites to the server, with an own household. */
  householdId: string | null;
}

export function InviteSheet({ open, onClose, householdId }: InviteSheetProps) {
  const { t } = useTranslation();
  return (
    <Sheet open={open} onClose={onClose} title={t('invites.title')}>
      {open ? <InviteCode householdId={householdId} /> : null}
    </Sheet>
  );
}

interface InviteCodeProps {
  householdId: string | null;
  /** Address from the configuration of the server, where known. */
  publicUrl?: string;
}

/** A new invite as text, as a link and as a code for the camera of a phone. */
export function InviteCode({ householdId, publicUrl }: InviteCodeProps) {
  const { t } = useTranslation();
  const runtime = useApp();
  const { run, error } = useAction();
  const [invite, setInvite] = useState<{ code: string; expiresAt: number } | null>(null);
  const [copied, setCopied] = useState(false);
  const shared = useSharedAddress(publicUrl);

  const create = useEffectEvent(() =>
    run(async () => {
      setInvite(await runtime.api.call(api.createInvite, { body: { householdId } }));
    }),
  );
  useEffect(() => void create(), []);

  if (error)
    return (
      <Text color="danger" role="alert">
        {error}
      </Text>
    );
  if (!invite) return <View style={styles.placeholder} />;
  const origin = shared ?? (isWeb ? window.location.origin : runtime.api.baseUrl);
  const link = `${origin}/invite/${invite.code}`;
  return (
    <View style={styles.content}>
      {shared ? <QrCode text={link} label={t('invites.title')} /> : null}
      <Text variant="heading" selectable>
        {invite.code}
      </Text>
      <Text color="inkMuted">{t('invites.until', { date: formatDate(invite.expiresAt) })}</Text>
      <Button
        size="large"
        kind="primary"
        label={t(copied ? 'invites.copied' : isWeb ? 'invites.copy' : 'invites.share')}
        onPress={() => void shareText(link).then(setCopied)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  placeholder: { height: 130 },
  content: { gap: space.md, paddingTop: space.xs },
});
