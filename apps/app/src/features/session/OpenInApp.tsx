import { useTranslation } from 'react-i18next';
import { Linking } from 'react-native';
import { isWeb } from '@/lib/platform';
import { Button } from '@/ui';

const isPhone = () => /Android|iPhone|iPad/i.test(navigator.userAgent);

/** On a phone in the browser: hands the page over to the installed app, with this server. */
export function OpenInApp({ path }: { path: string }) {
  const { t } = useTranslation();
  if (!isWeb || !isPhone()) return null;
  const server = encodeURIComponent(window.location.origin);
  return (
    <Button
      size="large"
      label={t('server.openInApp')}
      onPress={() => void Linking.openURL(`kirja://${path}?server=${server}`)}
    />
  );
}
