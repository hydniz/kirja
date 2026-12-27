import { useEffect, useEffectEvent, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { readPreference, writePreference } from '@/lib/preferences';
import { canSpeak, speak, stopSpeaking } from '@/lib/voice';
import { space } from '@/theme/tokens';
import { Button, Chip, Notice } from '@/ui';

const KEY = 'readEvery';

interface ReadAloudProps {
  text: string;
  language: string;
}

/** Reads the step on the screen, or every new one by itself. Needs the step as its key. */
export function ReadAloud({ text, language }: ReadAloudProps) {
  const { t } = useTranslation();
  const [isReading, setReading] = useState(false);
  const [hasNoVoice, setNoVoice] = useState(false);
  const [isEvery, setEvery] = useState(() => readPreference(KEY) === 'on');

  const read = () =>
    speak(text, language, () => setReading(false)).then((worked) => {
      setReading(worked);
      setNoVoice(!worked);
    });
  const readNew = useEffectEvent(() => {
    if (isEvery) void read();
  });
  useEffect(() => {
    readNew();
    return stopSpeaking;
  }, []);

  if (!canSpeak) return null;
  return (
    <>
      <View style={styles.row}>
        <Button
          size="large"
          icon={isReading ? 'close' : 'sound'}
          label={t(isReading ? 'cook.stopReading' : 'cook.readAloud')}
          onPress={() => {
            if (!isReading) return void read();
            stopSpeaking();
            setReading(false);
          }}
        />
        <Chip
          label={t('cook.readEvery')}
          selected={isEvery}
          onPress={() => {
            setEvery(!isEvery);
            writePreference(KEY, isEvery ? 'off' : 'on');
            if (!isEvery && !isReading) void read();
          }}
        />
      </View>
      {hasNoVoice ? <Notice text={t('cook.noVoice')} /> : null}
    </>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space.md },
});
