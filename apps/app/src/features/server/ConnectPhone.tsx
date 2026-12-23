import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { useApp } from '@/features/session/AppProvider';
import { isWeb } from '@/lib/platform';
import { space } from '@/theme/tokens';
import { Notice, QrCode, Text } from '@/ui';

const isLocal = (address: string) => /^https?:\/\/(?:localhost|127\.|\[::1\])/.test(address);

/** The address other devices reach this server with, null when only this machine does. */
export function useSharedAddress(publicUrl?: string): string | null {
  const { api: client } = useApp();
  const known = [publicUrl, isWeb ? window.location.origin : client.baseUrl];
  const address = known.find((value) => value && !isLocal(value));
  return address?.replace(/\/$/, '') ?? null;
}

/** For a phone that opens the server for the first time, with the app or in the browser. */
export function ConnectPhone({ publicUrl }: { publicUrl: string }) {
  const { t } = useTranslation();
  const address = useSharedAddress(publicUrl);
  if (!address) return <Notice text={t('serverAdmin.onlyLocal')} />;
  return (
    <View style={styles.content}>
      <QrCode text={`${address}/welcome`} label={t('serverAdmin.phone')} />
      <Text color="inkMuted" selectable>
        {address}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({ content: { gap: space.md, alignItems: 'flex-start' } });
