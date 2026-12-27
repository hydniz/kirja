import { useTranslation } from 'react-i18next';
import { AiSettings } from '@/features/ai/AiSettings';
import { SettingsPage } from '@/features/settings/SettingsPage';

export default function AiScreen() {
  const { t } = useTranslation();
  return (
    <SettingsPage title={t('ai.features')} help={t('ai.help')}>
      <AiSettings />
    </SettingsPage>
  );
}
