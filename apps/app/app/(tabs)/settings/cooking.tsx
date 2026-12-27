import { useTranslation } from 'react-i18next';
import { CookingPreferences } from '@/features/settings/CookingPreferences';
import { SettingsPage } from '@/features/settings/SettingsPage';

export default function CookingScreen() {
  const { t } = useTranslation();
  return (
    <SettingsPage title={t('settings.cooking')}>
      <CookingPreferences />
    </SettingsPage>
  );
}
