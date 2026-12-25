import { api, type ShareLink } from '@kirja/contracts';
import { useEffect, useEffectEvent, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { useSharedAddress } from '@/features/server/ConnectPhone';
import { useApp } from '@/features/session/AppProvider';
import { isWeb } from '@/lib/platform';
import { shareText } from '@/lib/share';
import { useAction } from '@/lib/use-action';
import { space } from '@/theme/tokens';
import { Button, Notice, QrCode, Sheet, Text } from '@/ui';

interface ShareLinkSheetProps {
  open: boolean;
  onClose: () => void;
  recipeId: string;
  variantId: string;
}

/** A page anyone with the link can read, without an account. */
export function ShareLinkSheet({ open, onClose, ...recipe }: ShareLinkSheetProps) {
  const { t } = useTranslation();
  return (
    <Sheet open={open} onClose={onClose} title={t('shareLink.title')}>
      {open ? <LinkForm {...recipe} /> : null}
    </Sheet>
  );
}

function LinkForm({ recipeId, variantId }: Pick<ShareLinkSheetProps, 'recipeId' | 'variantId'>) {
  const { t } = useTranslation();
  const runtime = useApp();
  const shared = useSharedAddress();
  const { run, busy, error } = useAction();
  // Undefined until the server answered.
  const [link, setLink] = useState<ShareLink | null>();
  const [copied, setCopied] = useState(false);

  const load = useEffectEvent(() =>
    run(async () => {
      const { links } = await runtime.api.call(api.shareLinks, { params: { id: recipeId } });
      setLink(links.find((candidate) => candidate.variantId === variantId) ?? null);
    }),
  );
  useEffect(() => void load(), []);

  const origin = shared ?? (isWeb ? window.location.origin : runtime.api.baseUrl);
  const address = link ? `${origin.replace(/\/$/, '')}/share/${link.token}` : '';
  return (
    <View style={styles.content}>
      {error ? (
        <Text color="accent" role="alert">
          {error}
        </Text>
      ) : null}
      {link === null ? (
        <>
          <Text>{t('shareLink.off')}</Text>
          <Button
            size="large"
            kind="primary"
            label={t('shareLink.create')}
            disabled={busy}
            onPress={() =>
              void run(async () => {
                // The server has to know the recipe as it is now.
                await runtime.sync.run();
                setLink(
                  await runtime.api.call(api.createShareLink, {
                    params: { id: recipeId },
                    body: { variantId },
                  }),
                );
              })
            }
          />
        </>
      ) : null}
      {link ? (
        <>
          <Text>{t('shareLink.on')}</Text>
          {shared ? (
            <QrCode text={address} label={t('shareLink.title')} />
          ) : (
            <Notice text={t('shareLink.onlyLocal')} />
          )}
          <Text variant="small" color="inkMuted" selectable>
            {address}
          </Text>
          <View style={styles.buttons}>
            <Button
              size="large"
              grow
              label={t('shareLink.end')}
              disabled={busy}
              onPress={() =>
                void run(async () => {
                  await runtime.api.call(api.removeShareLink, { params: { id: link.id } });
                  setCopied(false);
                  setLink(null);
                })
              }
            />
            <Button
              size="large"
              grow
              kind="primary"
              label={t(copied ? 'common.copied' : isWeb ? 'common.copy' : 'recipe.share')}
              onPress={() => void shareText(address).then(setCopied)}
            />
          </View>
        </>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  content: { gap: space.md, paddingTop: space.xs, minHeight: 120 },
  buttons: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
});
