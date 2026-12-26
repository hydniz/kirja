import { api, type CalendarLink } from '@kirja/contracts';
import { textLanguage } from '@kirja/core';
import { useEffect, useEffectEvent, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Linking, StyleSheet, View } from 'react-native';
import { useSharedAddress } from '@/features/server/ConnectPhone';
import { useApp } from '@/features/session/AppProvider';
import { isWeb } from '@/lib/platform';
import { shareText } from '@/lib/share';
import { useAction } from '@/lib/use-action';
import { space } from '@/theme/tokens';
import { Button, Notice, QrCode, Sheet, Text } from '@/ui';
import { useShopper } from './use-plan';

/** A private address that shows the plan in the calendar of a phone and keeps it up to date. */
export function CalendarSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { t } = useTranslation();
  const shopper = useShopper();
  return (
    <Sheet open={open} onClose={onClose} title={t('calendar.title')}>
      {open && shopper ? (
        <LinkForm householdId={shopper.householdId} language={textLanguage(shopper.language)} />
      ) : null}
    </Sheet>
  );
}

function LinkForm({ householdId, language }: { householdId: string; language: 'de' | 'en' }) {
  const { t } = useTranslation();
  const runtime = useApp();
  const shared = useSharedAddress();
  const { run, busy, error } = useAction();
  // Undefined until the server answered.
  const [link, setLink] = useState<CalendarLink | null>();
  const [copied, setCopied] = useState(false);
  const params = { id: householdId };

  const load = useEffectEvent(() =>
    run(async () => setLink((await runtime.api.call(api.calendarLink, { params })).link)),
  );
  useEffect(() => void load(), []);

  const origin = shared ?? (isWeb ? window.location.origin : runtime.api.baseUrl);
  const address = link ? `${origin.replace(/\/$/, '')}/calendar/${link.token}.ics` : '';
  // Calendars take addresses of this kind as something to subscribe to, not as a file.
  const subscription = address.replace(/^https?:/, 'webcal:');
  return (
    <View style={styles.content}>
      {error ? (
        <Text color="accent" role="alert">
          {error}
        </Text>
      ) : null}
      {link === null ? (
        <>
          <Text>{t('calendar.off')}</Text>
          <Button
            size="large"
            kind="primary"
            label={t('shareLink.create')}
            disabled={busy}
            onPress={() =>
              void run(async () =>
                setLink(
                  await runtime.api.call(api.createCalendarLink, { params, body: { language } }),
                ),
              )
            }
          />
        </>
      ) : null}
      {link ? (
        <>
          <Text>{t('calendar.on')}</Text>
          {shared ? (
            <QrCode text={subscription} label={t('calendar.title')} />
          ) : (
            <Notice text={t('shareLink.onlyLocal')} />
          )}
          <Button
            size="large"
            kind="primary"
            label={t('calendar.subscribe')}
            onPress={() => void Linking.openURL(subscription).catch(() => undefined)}
          />
          <Text variant="small" color="inkMuted">
            {t('calendar.google')}
          </Text>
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
                  await runtime.api.call(api.removeCalendarLink, { params });
                  setCopied(false);
                  setLink(null);
                })
              }
            />
            <Button
              size="large"
              grow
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
