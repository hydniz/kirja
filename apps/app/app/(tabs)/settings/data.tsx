import { useTranslation } from 'react-i18next';
import { SettingsPage } from '@/features/settings/SettingsPage';
import { DataTransfer } from '@/features/transfer/DataTransfer';

export default function DataScreen() {
  const { t } = useTranslation();
  return (
    <SettingsPage title={t('data.title')}>
      <DataTransfer />
    </SettingsPage>
  );
}
