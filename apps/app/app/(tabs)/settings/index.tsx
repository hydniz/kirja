import { DisplayPage } from '@/features/settings/DisplayPage';
import { SettingsList } from '@/features/settings/SettingsList';
import { useSplitLayout } from '@/ui';

export default function SettingsScreen() {
  // On wide screens the list stands next to this and all other pages of the settings.
  return useSplitLayout() ? <DisplayPage /> : <SettingsList />;
}
