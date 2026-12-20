import { useTranslation } from 'react-i18next';
import { Screen, Text } from '@/ui';

export default function PantryScreen() {
  const { t } = useTranslation();
  return (
    <Screen title={t('pantry.title')}>
      <Text color="inkMuted">{t('pantry.empty')}</Text>
    </Screen>
  );
}
