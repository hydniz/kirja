import { router, usePathname } from 'expo-router';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { SafeAreaInsetsContext, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '@/theme/theme';
import { space } from '@/theme/tokens';
import { Button, Notice } from '@/ui';
import { useSession, useSyncStatus } from './AppProvider';

/** Says above every page when the session ended, because nothing reaches the server then. */
export function SessionBar({ children }: { children: ReactNode }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { user, setupDone } = useSession();
  const { failure } = useSyncStatus();
  const pathname = usePathname();
  const hasEnded = failure === 'session_expired' || failure === 'unauthorized';
  const isShown = hasEnded && user !== null && setupDone && pathname !== '/sign-in';
  return (
    <View style={styles.page}>
      {isShown ? (
        <View
          style={[styles.bar, { paddingTop: insets.top + space.sm, backgroundColor: colors.bg }]}
        >
          <Notice text={t('sync.signInAgain')}>
            <Button label={t('account.signIn')} onPress={() => router.push('/sign-in')} />
          </Notice>
        </View>
      ) : null}
      <SafeAreaInsetsContext value={isShown ? { ...insets, top: 0 } : insets}>
        <View style={styles.page}>{children}</View>
      </SafeAreaInsetsContext>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1 },
  bar: { paddingHorizontal: space.lg, paddingBottom: space.sm },
});
