import { BackButton, Screen, useSplitLayout, type ScreenProps } from '@/ui';

/** A page of the settings. Next to the list it needs no way back. */
export function SettingsPage(props: Omit<ScreenProps, 'before'>) {
  const split = useSplitLayout();
  return <Screen {...props} before={split ? null : <BackButton fallback="/settings" />} />;
}
