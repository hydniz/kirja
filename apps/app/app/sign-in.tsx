import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { AccountForm } from '@/features/session/AccountForm';
import { useUser } from '@/features/session/AppProvider';
import { BackButton, Screen } from '@/ui';

/** For people whose session ended. Their data stays on the device. */
export default function SignInScreen() {
  const { t } = useTranslation();
  const { email } = useUser();
  return (
    <Screen title={t('account.signIn')} before={<BackButton />}>
      <View style={styles.form}>
        <AccountForm
          registration="closed"
          initialEmail={email}
          onDone={() => router.replace('/')}
        />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({ form: { maxWidth: 440 } });
