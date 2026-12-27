import { useTranslation } from 'react-i18next';
import { Reminders } from '@/features/reminders/Reminders';
import { SettingsPage } from '@/features/settings/SettingsPage';

export default function RemindersScreen() {
  const { t } = useTranslation();
  return (
    <SettingsPage title={t('reminders.title')} help={t('reminders.help')}>
      <Reminders />
    </SettingsPage>
  );
}
