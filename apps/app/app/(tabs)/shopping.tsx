import { useTranslation } from 'react-i18next';
import { Screen, Text } from '@/ui';

export default function ShoppingScreen() {
  const { t } = useTranslation();
  return (
    <Screen title={t('shopping.title')}>
      <Text color="inkMuted">{t('shopping.empty')}</Text>
    </Screen>
  );
}
