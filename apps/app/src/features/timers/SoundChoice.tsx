import { useAudioPlayer } from 'expo-audio';
import { useTranslation } from 'react-i18next';
import { useChangeSettings, useSettings } from '@/features/settings/use-settings';
import { Field, Tabs } from '@/ui';
import { soundOf, timerSoundNames, timerSounds, type TimerSound } from './sounds';

/** How finished timers ring. A choice plays once. */
export function SoundChoice() {
  const { t } = useTranslation();
  const settings = useSettings();
  const change = useChangeSettings();
  const player = useAudioPlayer(null);
  return (
    <Field label={t('settings.timerSound')} help={t('settings.timerSoundHelp')}>
      <Tabs
        label={t('settings.timerSound')}
        value={soundOf(settings?.timerSound)}
        options={timerSoundNames.map((value) => ({ value, label: t(`timers.sound.${value}`) }))}
        onChange={(sound: TimerSound) => {
          player.replace(timerSounds[sound]);
          player.play();
          void change({ timerSound: sound });
        }}
      />
    </Field>
  );
}
