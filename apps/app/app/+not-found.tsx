import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { Button, Screen } from '@/ui';

export default function NotFoundScreen() {
  const { t } = useTranslation();
  return (
    <Screen title={t('notFound.title')}>
      <View style={{ flexDirection: 'row' }}>
        <Button label={t('notFound.home')} onPress={() => router.replace('/')} />
      </View>
    </Screen>
  );
}
