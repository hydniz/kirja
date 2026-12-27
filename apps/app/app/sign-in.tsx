import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { AccountForm } from '@/features/session/AccountForm';
import { useApp, useUser } from '@/features/session/AppProvider';
import { space } from '@/theme/tokens';
import { BackButton, Screen, Text } from '@/ui';

/** For people whose session ended. Their data stays on the device. */
export default function SignInScreen() {
  const { t } = useTranslation();
  const { id, email } = useUser();
  const { getSession } = useApp();
  return (
    <Screen title={t('account.signIn')} before={<BackButton />}>
      <View style={styles.form}>
        {email === '' ? <Text>{t('helped.askForCode')}</Text> : null}
        <AccountForm
          registration="closed"
          initialEmail={email}
          onDone={() => {
            const isSame = getSession().user?.id === id;
            if (isSame && router.canGoBack()) router.back();
            else router.replace('/');
          }}
        />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({ form: { maxWidth: 440, gap: space.lg } });
